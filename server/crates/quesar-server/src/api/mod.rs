//! The `/api/fn/*` server-function API and the plumbing shared by every
//! endpoint that is not an auth route: the error envelope, bounded JSON
//! bodies, and the services that need no database.
//!
//! A function is `POST /api/fn/<name>` with the input itself as the JSON body.
//! Everything under the mount is same-origin only, checked before the name or
//! the method is looked at, so a cross-site caller cannot probe which names
//! exist (the TypeScript dispatcher does the same).

pub mod body;
pub mod chat;
pub mod connections;
pub mod csp_report;
pub mod error;
pub mod fn_router;
pub mod functions;
pub mod telemetry;
pub mod v1;

use std::net::IpAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::extract::Request;
use axum::http::HeaderValue;
use axum::http::header::CACHE_CONTROL;
use axum::middleware::{self, Next};
use axum::response::Response;
use quesar_auth::AuthConfig;
use quesar_contract::commerce::CommerceReadiness;
use quesar_services::billing::BillingConfig;
use quesar_services::catalog::{Catalog, CatalogError};
use quesar_services::crypto::SealingKeys;
use quesar_services::llm::{HttpLlm, LlmClient};
use quesar_services::turnstile::TurnstileConfig;

pub use error::ApiError;
pub use fn_router::FnRouter;

use crate::auth::extract::{ClientIp, SameOrigin};
use crate::auth::{BuildError, reissue};
use crate::config::Config;
use crate::router::AppState;

/// Where the functions are mounted.
pub const MOUNT: &str = "/api/fn";

const HTTP_TIMEOUT: Duration = Duration::from_secs(10);

/// What public endpoints need and no database provides. Fields are public so a
/// test can replace one before the router is built.
#[derive(Debug, Clone)]
pub struct PublicServices {
    /// The origins [`SameOrigin`] accepts: the configured public origin, plus
    /// the local development origins outside production.
    pub trusted_origins: Vec<String>,
    /// Turnstile settings, read once at startup.
    pub turnstile: TurnstileConfig,
    /// `QUASAR_SERVICE_ORIGIN` normalised, or `None` when unset or malformed.
    pub quasar_default_origin: Option<String>,
    /// What `commerce.getCommerceReadiness` answers.
    pub commerce: CommerceReadiness,
    /// For outbound calls (Turnstile siteverify): follows no redirects, times
    /// out after 10 s.
    pub http: reqwest::Client,
}

impl PublicServices {
    /// The production constructor; the HTTP client is the one that can fail.
    pub fn build(config: &Config) -> Result<Self, BuildError> {
        Ok(Self::with_http(
            config,
            http_client().map_err(BuildError::HttpClient)?,
        ))
    }

    /// What [`crate::router_with`] uses when the caller built none.
    pub(crate) fn from_config(config: &Config) -> Self {
        // Building the client only fails when no TLS backend initialises;
        // `build` (what `main` calls first) reports that and exits, so this
        // convenience path for tests never reaches the default client.
        Self::with_http(config, http_client().unwrap_or_default())
    }

    fn with_http(config: &Config, http: reqwest::Client) -> Self {
        let environment = &config.environment;
        let auth = AuthConfig::from_lookup(
            |name| environment.read(name).map(str::to_owned),
            config.production,
        );
        Self {
            trusted_origins: auth.trusted_origins,
            turnstile: functions::config::turnstile(environment),
            quasar_default_origin: functions::config::quasar_default_origin(environment),
            commerce: functions::config::commerce(environment),
            http,
        }
    }
}

/// Startup configuration used by signed-in functions.
pub struct SignedInServices {
    pub sealing: SealingKeys,
    pub catalog: Result<&'static Catalog, &'static CatalogError>,
    pub billing: BillingConfig,
    pub llm: Arc<dyn LlmClient>,
}

impl SignedInServices {
    pub fn build(config: &Config) -> Self {
        Self {
            sealing: SealingKeys::new(
                config.environment.read("APP_ENCRYPTION_KEY"),
                config.environment.read("APP_ENCRYPTION_KEY_PREVIOUS"),
            ),
            catalog: Catalog::embedded(),
            // Billing applies ECMAScript trim to the raw values, including its
            // handling of U+FEFF and U+0085, just as env.server.ts does.
            billing: BillingConfig::from_lookup(|key| config.environment.raw(key)),
            // As in `PublicServices::from_config`: `main` has already failed if
            // no client can be built. Each model request sets its own timeout.
            llm: Arc::new(HttpLlm::from_lookup(
                |key| config.environment.read(key),
                http_client().unwrap_or_default(),
            )),
        }
    }
}

fn http_client() -> Result<reqwest::Client, reqwest::Error> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(HTTP_TIMEOUT)
        .build()
}

/// The address to give Cloudflare as `remoteip`: only a real client address.
/// Loopback and unspecified addresses (the proxy's own, when no header is
/// trusted) and any text that is not an address (`unknown`, a header list) are
/// never forwarded (plan decision 10).
pub fn remote_ip(ip: &ClientIp) -> Option<String> {
    let address: IpAddr = ip.0.parse().ok()?;
    let address = address.to_canonical();
    (!address.is_loopback() && !address.is_unspecified()).then(|| ip.0.clone())
}

/// The functions the server offers.
pub fn functions() -> FnRouter {
    functions::register(FnRouter::new())
}

/// An unknown path below the mount: JSON, never the static site's HTML 404.
async fn unknown_function() -> ApiError {
    ApiError::UnknownFunction
}

/// A known path with a method it does not take: JSON, not axum's empty 405.
/// axum adds the `Allow` header itself.
pub async fn method_not_allowed() -> ApiError {
    ApiError::MethodNotAllowed
}

/// Refuses a request that is not from a trusted origin. A layer, so it also
/// guards the fallbacks.
async fn same_origin(_: SameOrigin, request: Request, next: Next) -> Response {
    next.run(request).await
}

/// Every response under the mount is private.
async fn no_store(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// The router mounted at [`MOUNT`]: the functions, JSON fallbacks, the
/// same-origin check in front of all of them, and the session-cookie re-issue
/// the `/api/auth` router has. It is returned as a service: a nested `Router`
/// answers `/api/fn` but not `/api/fn/`, a nested service answers both.
pub fn routes(state: &Arc<AppState>, functions: FnRouter) -> Router {
    let (router, _names) = functions.finish();
    router
        .fallback(unknown_function)
        .method_not_allowed_fallback(method_not_allowed)
        .layer(middleware::from_fn(reissue::reissue_cookie))
        .layer(middleware::from_fn_with_state(
            Arc::clone(state),
            same_origin,
        ))
        .layer(middleware::from_fn(no_store))
        .with_state(Arc::clone(state))
}
