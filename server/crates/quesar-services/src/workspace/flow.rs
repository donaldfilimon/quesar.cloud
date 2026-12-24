//! The single-use OAuth flow of one connection: a row that binds the state to
//! the user, the provider and the browser that started it. The PKCE verifier
//! stays on the server.

use std::fmt;

use http::HeaderMap;
use quesar_auth::ids::new_id;
use quesar_auth::oauth::flow::{FLOW_TTL, cookie, read_cookie};
use quesar_auth::oauth::pkce::Verifier;
use quesar_auth::session;
use quesar_auth::token::{SecretToken, token_hash};
use quesar_contract::connections::WorkspaceProvider;
use subtle::ConstantTimeEq;

use super::{WorkspaceError, WorkspaceService, slug};

pub const STATE_COOKIE: &str = "__Host-quesar_workspace_state";

/// Where to send the browser, and the cookie to send with it.
pub struct Started {
    pub location: String,
    pub cookie: String,
}

impl fmt::Debug for Started {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Started").finish_non_exhaustive()
    }
}

pub fn clear_cookie() -> String {
    cookie(STATE_COOKIE, "", 0)
}

impl WorkspaceService {
    /// Starts a flow and forgets this user's earlier one for the provider.
    pub async fn start(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
        redirect_uri: &str,
    ) -> Result<Started, WorkspaceError> {
        let now = self.now();
        let (state, binding) = (SecretToken::generate(), SecretToken::generate());
        let verifier = Verifier::generate();
        let location = self
            .authorize_url(
                provider,
                redirect_uri,
                state.expose(),
                &verifier.challenge(),
            )
            .ok_or(WorkspaceError::NotConnected)?;
        sqlx::query(
            "with earlier as (
               delete from auth_flows
               where kind = 'workspace_oauth' and user_id = $2 and provider = $3
             )
             insert into auth_flows
               (id, kind, provider, state_hash, binding_hash, user_id, payload, created_at, expires_at)
             values ($1, 'workspace_oauth', $3, $4, $5, $2, jsonb_build_object('verifier', $6::text), $7, $8)",
        )
        .bind(new_id())
        .bind(user_id)
        .bind(slug(provider))
        .bind(state.hash().as_slice())
        .bind(binding.hash().as_slice())
        .bind(verifier.expose())
        .bind(now)
        .bind(now + FLOW_TTL)
        .execute(&self.pool)
        .await?;
        if let Err(error) = session::maybe_prune(&self.pool, now).await {
            tracing::warn!(%error, "pruning expired flows failed");
        }
        Ok(Started {
            location,
            cookie: cookie(STATE_COOKIE, binding.expose(), FLOW_TTL.whole_seconds()),
        })
    }

    /// Takes the flow for `state` out of the table and returns its verifier,
    /// if it is this user's, for this provider, unexpired, and started by the
    /// browser that sent `headers`.
    pub async fn consume(
        &self,
        user_id: &str,
        provider: WorkspaceProvider,
        state: &str,
        headers: &HeaderMap,
    ) -> Result<Option<Verifier>, WorkspaceError> {
        let row: Option<(Vec<u8>, String, bool)> = sqlx::query_as(
            "delete from auth_flows
             where state_hash = $1 and kind = 'workspace_oauth' and user_id = $2 and provider = $3
             returning binding_hash, payload ->> 'verifier', expires_at > $4",
        )
        .bind(token_hash(state).as_slice())
        .bind(user_id)
        .bind(slug(provider))
        .bind(self.now())
        .fetch_optional(&self.pool)
        .await?;
        let Some((binding, verifier, true)) = row else {
            return Ok(None);
        };
        let same_browser = read_cookie(headers, STATE_COOKIE).is_some_and(|presented| {
            bool::from(token_hash(&presented).as_slice().ct_eq(binding.as_slice()))
        });
        Ok(same_browser.then(|| Verifier::from_stored(verifier)))
    }
}
