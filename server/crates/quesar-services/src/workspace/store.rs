//! The sealed refresh tokens, and access tokens minted from them.

use std::sync::{Arc, MutexGuard};

use quesar_auth::deletion::{BoxFuture, WorkspaceRevoker};
use quesar_auth::oauth::pkce::Verifier;
use quesar_auth::user_lock;
use quesar_contract::True;
use quesar_contract::connections::{
    ConnectionReason, WorkspaceConnection, WorkspaceConnections, WorkspaceDisconnected,
    WorkspaceFile, WorkspaceProvider,
};
use time::OffsetDateTime;

use super::provider::Grant;
use super::{Cached, PROVIDERS, Secret, WorkspaceError, WorkspaceService, label, parse, slug};
use crate::console::iso;
use crate::crypto::CryptoError;

/// Binds a sealed token to one user and provider.
fn aad(user_id: &str, provider: WorkspaceProvider) -> String {
    format!("workspace:{}:{user_id}", slug(provider))
}

impl From<CryptoError> for WorkspaceError {
    fn from(error: CryptoError) -> Self {
        match error {
            CryptoError::NotConfigured | CryptoError::InvalidKey => Self::EncryptionNotConfigured,
            _ => Self::ReauthRequired,
        }
    }
}

#[derive(sqlx::FromRow)]
struct Row {
    provider: String,
    account_email: Option<String>,
    scope: Option<String>,
    connected_at: OffsetDateTime,
    sealed: String,
}

type Cache = std::collections::HashMap<(WorkspaceProvider, String), Cached>;

impl WorkspaceService {
    /// Never held across an await.
    fn cache(&self) -> MutexGuard<'_, Cache> {
        self.cache
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn forget(&self, user_id: &str, provider: WorkspaceProvider) {
        self.cache().remove(&(provider, user_id.to_owned()));
    }

    fn open(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
        sealed: &str,
    ) -> Result<Secret, WorkspaceError> {
        Ok(Secret::new(
            self.sealing.open(sealed, &aad(user_id, provider))?,
        ))
    }

    async fn sealed(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
    ) -> Result<Option<String>, WorkspaceError> {
        Ok(sqlx::query_scalar(
            "select sealed from workspace_connections where user_id = $1 and provider = $2",
        )
        .bind(user_id)
        .bind(slug(provider))
        .fetch_optional(&self.pool)
        .await?)
    }

    /// Both providers: what this server offers and what this user has.
    pub async fn connections(&self, user_id: &str) -> Result<WorkspaceConnections, WorkspaceError> {
        let mut rows: Vec<Row> = sqlx::query_as(
            "select provider, account_email, scope, connected_at, sealed
             from workspace_connections where user_id = $1",
        )
        .bind(user_id)
        .fetch_all(&self.pool)
        .await?;
        let providers = PROVIDERS.into_iter().map(|provider| {
            let row = rows
                .iter()
                .position(|row| row.provider == slug(provider))
                .map(|at| rows.swap_remove(at));
            // Without a key nothing can be judged, and the blocker says so.
            let reauth = row.as_ref().is_some_and(|row| {
                matches!(
                    self.open(user_id, provider, &row.sealed),
                    Err(WorkspaceError::ReauthRequired)
                )
            });
            let blocker = self.blocker(provider);
            let stored = row.is_some();
            let (account_email, scope, connected_at) = row.map_or((None, None, None), |row| {
                (row.account_email, row.scope, Some(iso(row.connected_at)))
            });
            WorkspaceConnection {
                provider,
                label: label(provider),
                configured: blocker.is_none(),
                reason: blocker.or(reauth.then_some(ConnectionReason::ReauthRequired)),
                connected: stored && !reauth,
                stored,
                account_email,
                scope,
                connected_at,
            }
        });
        Ok(WorkspaceConnections {
            ok: True,
            providers: providers.collect(),
        })
    }

    /// Exchanges the code and stores the refresh token. A reconnect keeps the
    /// first connection date.
    pub async fn connect(
        self: &Arc<Self>,
        user_id: &str,
        provider: WorkspaceProvider,
        code: String,
        verifier: Verifier,
        redirect_uri: String,
    ) -> Result<(), WorkspaceError> {
        let (service, user_id) = (Arc::clone(self), user_id.to_owned());
        tokio::spawn(async move {
            let grant = service
                .exchange(provider, &code, &verifier, &redirect_uri)
                .await?;
            // Without one the connection would stop working within an hour.
            let refresh = grant
                .refresh
                .as_ref()
                .ok_or(WorkspaceError::NoRefreshToken)?;
            let email = service.account_email(provider, &grant.access).await;
            let saved = service
                .save(&user_id, provider, refresh, email, grant.scope.as_deref())
                .await;
            if matches!(saved, Err(WorkspaceError::UserGone)) {
                // Nobody could ever revoke it later.
                service.revoke_grant(provider, refresh.expose()).await;
            }
            saved
        })
        .await
        .map_err(|_| WorkspaceError::Interrupted)?
    }

    async fn save(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
        refresh: &Secret,
        email: Option<String>,
        scope: Option<&str>,
    ) -> Result<(), WorkspaceError> {
        let sealed = self
            .sealing
            .seal(refresh.expose(), &aad(user_id, provider))?;
        let mut tx = self.pool.begin().await?;
        if !user_lock::share(&mut tx, user_id).await? {
            return Err(WorkspaceError::UserGone);
        }
        sqlx::query(
            "insert into workspace_connections
               (user_id, provider, account_email, scope, sealed, connected_at, updated_at)
             values ($1, $2, $3, $4, $5, $6, $6)
             on conflict (user_id, provider) do update set
               account_email = excluded.account_email, scope = excluded.scope,
               sealed = excluded.sealed, updated_at = excluded.updated_at",
        )
        .bind(user_id)
        .bind(slug(provider))
        .bind(email)
        .bind(scope)
        .bind(sealed)
        .bind(self.now())
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        self.forget(user_id, provider);
        Ok(())
    }

    /// The revoke half of a disconnect: a token that does not open cannot be
    /// revoked.
    async fn try_revoke(&self, user_id: &str, provider: WorkspaceProvider) -> bool {
        let token = match self.sealed(user_id, provider).await {
            Ok(Some(sealed)) => self.open(user_id, provider, &sealed),
            Ok(None) => return false,
            Err(error) => Err(error),
        };
        match token {
            Ok(token) => self.revoke_grant(provider, token.expose()).await,
            Err(error) => {
                tracing::warn!(provider = slug(provider), %error, "a workspace grant could not be revoked");
                false
            }
        }
    }

    /// Revokes where possible, then deletes whether or not that worked: a user
    /// who disconnects must end up disconnected.
    pub async fn disconnect(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
    ) -> Result<WorkspaceDisconnected, WorkspaceError> {
        let revoked = self.try_revoke(user_id, provider).await;
        let deleted =
            sqlx::query("delete from workspace_connections where user_id = $1 and provider = $2")
                .bind(user_id)
                .bind(slug(provider))
                .execute(&self.pool)
                .await?;
        self.forget(user_id, provider);
        Ok(WorkspaceDisconnected {
            ok: True,
            removed: deleted.rows_affected() > 0,
            revoked,
        })
    }

    /// The user's recent files.
    pub async fn list_files(
        self: &Arc<Self>,
        user_id: &str,
        provider: WorkspaceProvider,
        days: i64,
    ) -> Result<Vec<WorkspaceFile>, WorkspaceError> {
        let token = self.access_token(user_id, provider).await?;
        self.files(provider, &token, days).await
    }

    /// An access token, from the cache while the stored row is the one it was
    /// minted from, otherwise refreshed.
    async fn access_token(
        self: &Arc<Self>,
        user_id: &str,
        provider: WorkspaceProvider,
    ) -> Result<Secret, WorkspaceError> {
        let Some(sealed) = self.sealed(user_id, provider).await? else {
            self.forget(user_id, provider);
            return Err(WorkspaceError::NotConnected);
        };
        let key = (provider, user_id.to_owned());
        if let Some(cached) = self.cache().get(&key)
            && cached.sealed == sealed
            && cached.expires_at > self.now()
        {
            return Ok(cached.token.clone());
        }
        let refresh = self.open(user_id, provider, &sealed)?;
        let service = Arc::clone(self);
        tokio::spawn(async move { service.mint(key, sealed, refresh).await })
            .await
            .map_err(|_| WorkspaceError::Interrupted)?
    }

    async fn mint(
        &self,
        key: (WorkspaceProvider, String),
        read: String,
        refresh: Secret,
    ) -> Result<Secret, WorkspaceError> {
        let (provider, user_id) = (key.0, key.1.as_str());
        let Grant {
            access,
            refresh: next,
            expires_at,
            ..
        } = self.refresh(provider, refresh.expose()).await?;
        // A rotated refresh token replaces the one just spent, but only the
        // row that was read: a reconnect meanwhile wins.
        let minted_from = match next.filter(|next| next.expose() != refresh.expose()) {
            Some(next) => {
                let sealed = self.sealing.seal(next.expose(), &aad(user_id, provider))?;
                sqlx::query(
                    "update workspace_connections set sealed = $4, updated_at = $5
                     where user_id = $1 and provider = $2 and sealed = $3",
                )
                .bind(user_id)
                .bind(slug(provider))
                .bind(read)
                .bind(&sealed)
                .bind(self.now())
                .execute(&self.pool)
                .await?;
                sealed
            }
            None => read,
        };
        // Disconnected while the provider was answering: use nothing.
        let Some(stored) = self.sealed(user_id, provider).await? else {
            self.forget(user_id, provider);
            return Err(WorkspaceError::NotConnected);
        };
        if stored == minted_from {
            let now = self.now();
            let mut cache = self.cache();
            cache.retain(|_, cached| cached.expires_at > now);
            cache.insert(
                key,
                Cached {
                    token: access.clone(),
                    expires_at,
                    sealed: stored,
                },
            );
        }
        Ok(access)
    }
}

/// Account deletion revokes through the same path; it deletes the rows itself.
impl WorkspaceRevoker for WorkspaceService {
    fn revoke<'a>(&'a self, user_id: &'a str, provider: &'a str) -> BoxFuture<'a, bool> {
        Box::pin(async move {
            match parse(provider) {
                Some(provider) => self.try_revoke(user_id, provider).await,
                None => false,
            }
        })
    }
}
