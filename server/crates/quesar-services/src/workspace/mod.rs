//! Per-user Google Drive and SharePoint/OneDrive connections
//! (`src/lib/workspace-connectors/*.server.ts`).
//!
//! Only the refresh token is stored, sealed under the provider and the user.
//! Access tokens are minted on demand and kept in memory. A sequence that
//! spends something at the provider and must then write to the database runs
//! in its own task, so a request the browser drops cannot lose a rotated token
//! or leave a grant nobody knows about.

pub mod flow;
mod provider;
mod remote;
mod store;

use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use quesar_auth::Clock;
use quesar_auth::config::ClientSecret;
use quesar_auth::error::AuthError;
use quesar_auth::oauth::http::HttpError;
use quesar_contract::connections::{ConnectionReason, WorkspaceProvider};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::crypto::SealingKeys;

pub use provider::{Endpoints, label, parse, redirect_uri, slug};
pub use remote::requested_days;

/// A provider token: redacted in `Debug` and wiped on drop.
type Secret = ClientSecret;

pub const PROVIDERS: [WorkspaceProvider; 2] =
    [WorkspaceProvider::Google, WorkspaceProvider::Microsoft];

struct Client {
    id: String,
    secret: Secret,
}

/// Read once at startup. There is no environment override for the endpoints;
/// tests replace the field.
pub struct WorkspaceConfig {
    google: Option<Client>,
    microsoft: Option<Client>,
    pub endpoints: Endpoints,
    /// How long a file listing may take, the token included.
    pub listing_deadline: Duration,
    /// Outside production only.
    allow_http: bool,
}

impl WorkspaceConfig {
    pub fn from_lookup<'a>(lookup: impl Fn(&str) -> Option<&'a str>, production: bool) -> Self {
        let client = |id: &str, secret: &str| {
            Some(Client {
                id: lookup(id)?.to_owned(),
                secret: Secret::new(lookup(secret)?),
            })
        };
        Self {
            google: client("GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"),
            microsoft: client("MICROSOFT_OAUTH_CLIENT_ID", "MICROSOFT_OAUTH_CLIENT_SECRET"),
            endpoints: Endpoints::production(lookup("MICROSOFT_OAUTH_TENANT").unwrap_or("common")),
            listing_deadline: Duration::from_secs(15),
            allow_http: !production,
        }
    }

    fn client(&self, provider: WorkspaceProvider) -> Option<&Client> {
        match provider {
            WorkspaceProvider::Google => self.google.as_ref(),
            WorkspaceProvider::Microsoft => self.microsoft.as_ref(),
        }
    }
}

/// Why a workspace call failed. No variant carries a token, a code, a sealed
/// value or a provider's words.
#[derive(Debug)]
pub enum WorkspaceError {
    /// The user has no connection, or it was removed meanwhile.
    NotConnected,
    /// The stored token does not open with the current keys.
    ReauthRequired,
    /// Nothing can be sealed.
    EncryptionNotConfigured,
    /// The provider granted no refresh token.
    NoRefreshToken,
    /// The account was deleted while its connection was being made.
    UserGone,
    Provider(WorkspaceProvider, HttpError),
    Store(AuthError),
    /// The detached task stopped.
    Interrupted,
}

impl fmt::Display for WorkspaceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotConnected => f.write_str("not connected"),
            Self::ReauthRequired => f.write_str("the stored token does not open"),
            Self::EncryptionNotConfigured => f.write_str("encryption is not configured"),
            Self::NoRefreshToken => f.write_str("the provider granted no refresh token"),
            Self::UserGone => f.write_str("the account no longer exists"),
            Self::Provider(provider, error) => write!(f, "{}: {error}", slug(*provider)),
            Self::Store(error) => write!(f, "connection store: {error}"),
            Self::Interrupted => f.write_str("the task stopped"),
        }
    }
}

impl std::error::Error for WorkspaceError {}

impl From<sqlx::Error> for WorkspaceError {
    fn from(error: sqlx::Error) -> Self {
        Self::Store(error.into())
    }
}

impl From<AuthError> for WorkspaceError {
    fn from(error: AuthError) -> Self {
        Self::Store(error)
    }
}

struct Cached {
    token: Secret,
    expires_at: OffsetDateTime,
    /// The envelope it was minted from. Every write seals under a fresh IV, so
    /// a reconnect or a rotation always changes it.
    sealed: String,
}

pub struct WorkspaceService {
    pool: PgPool,
    sealing: SealingKeys,
    config: WorkspaceConfig,
    /// Follows no redirects and times out.
    http: reqwest::Client,
    clock: Arc<dyn Clock>,
    cache: Mutex<HashMap<(WorkspaceProvider, String), Cached>>,
}

impl fmt::Debug for WorkspaceService {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("WorkspaceService").finish_non_exhaustive()
    }
}

impl WorkspaceService {
    pub fn new(
        pool: PgPool,
        sealing: SealingKeys,
        config: WorkspaceConfig,
        http: reqwest::Client,
        clock: Arc<dyn Clock>,
    ) -> Self {
        Self {
            pool,
            sealing,
            config,
            http,
            clock,
            cache: Mutex::default(),
        }
    }

    pub fn listing_deadline(&self) -> Duration {
        self.config.listing_deadline
    }

    /// Why this provider cannot be connected on this server. Checked before a
    /// flow starts, so a code is never spent on a token that cannot be stored.
    pub fn blocker(&self, provider: WorkspaceProvider) -> Option<ConnectionReason> {
        if self.config.client(provider).is_none() {
            Some(ConnectionReason::ProviderNotConfigured)
        } else if !self.sealing.configured() {
            Some(ConnectionReason::EncryptionNotConfigured)
        } else {
            None
        }
    }

    fn now(&self) -> OffsetDateTime {
        self.clock.now()
    }
}
