//! `/api/workspace/*`: Google Drive and SharePoint connections.
//!
//! Connect and its callback are navigations that answer with a redirect to
//! `/console/workspace`; the rest answer JSON. Every route needs a session and
//! counts against the per-user `workspace` limit before it does anything else.

use std::sync::Arc;

use axum::Router;
use axum::extract::{Path, Query, State};
use axum::http::header::{CACHE_CONTROL, LOCATION, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::middleware;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use quesar_auth::oauth::provider::base_origin;
use quesar_contract::True;
use quesar_contract::connections::{ConnectionReason, WorkspaceFiles, WorkspaceProvider};
use quesar_services::rate_limit::Bucket;
use quesar_services::text::utf16_prefix;
use quesar_services::workspace::{self, WorkspaceError, flow};
use serde::{Deserialize, Serialize};

use super::{ApiError, method_not_allowed};
use crate::auth::extract::{AuthUser, SameOrigin};
use crate::auth::{AuthServices, reissue};
use crate::router::AppState;

/// Where the routes are mounted.
pub const MOUNT: &str = "/api/workspace";

type Shared = State<Arc<AppState>>;

async fn admit<'a>(state: &'a AppState, auth: &AuthUser) -> Result<&'a AuthServices, ApiError> {
    let services = state.auth_services()?;
    services.limit(Bucket::Workspace, &auth.user.id).await?;
    Ok(services)
}

/// Another person's file list must not stay in any cache.
fn private(body: impl Serialize) -> Response {
    let headers = [(CACHE_CONTROL, "private, no-store")];
    (headers, axum::Json(body)).into_response()
}

fn redirect(location: &str, cookie: Option<&str>) -> Result<Response, ApiError> {
    let header = |text: &str| {
        HeaderValue::from_str(text).map_err(|error| ApiError::internal("workspace", error))
    };
    let mut response = StatusCode::FOUND.into_response();
    let headers = response.headers_mut();
    headers.insert(LOCATION, header(location)?);
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    if let Some(cookie) = cookie {
        headers.append(SET_COOKIE, header(cookie)?);
    }
    Ok(response)
}

fn console_page(services: &AuthServices, query: &str) -> String {
    format!(
        "{}/console/workspace?{query}",
        base_origin(&services.config)
    )
}

async fn connect(
    State(state): Shared,
    auth: AuthUser,
    Path(name): Path<String>,
) -> Result<Response, ApiError> {
    let services = admit(&state, &auth).await?;
    let back = |code: &str| redirect(&console_page(services, &format!("error={code}")), None);
    let Some(provider) = workspace::parse(&name) else {
        return back("unknown_provider");
    };
    if let Some(blocker) = services.workspace.blocker(provider) {
        return back(blocker.code());
    }
    let uri = workspace::redirect_uri(&base_origin(&services.config), provider);
    match services
        .workspace
        .start(&auth.user.id, provider, &uri)
        .await
    {
        Ok(started) => redirect(&started.location, Some(&started.cookie)),
        Err(error) => {
            tracing::error!(%error, "a workspace connection could not be started");
            back("connection_failed")
        }
    }
}

#[derive(Deserialize)]
struct Callback {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

/// The `?error=` code to return with, or nothing when the account is connected.
async fn finish(
    services: &AuthServices,
    user_id: &str,
    provider: WorkspaceProvider,
    query: Callback,
    headers: &HeaderMap,
) -> Result<(), String> {
    let store = &services.workspace;
    // Taken first whatever the provider said, so no flow is usable twice.
    let verifier = match &query.state {
        Some(state) => store
            .consume(user_id, provider, state, headers)
            .await
            .map_err(|error| {
                tracing::error!(%error, "a workspace flow could not be read");
                "connection_failed"
            })?,
        None => None,
    };
    if let Some(denied) = query.error.filter(|error| !error.is_empty()) {
        // The page shows a sentence for the codes it knows and never this text.
        let code = utf8_percent_encode(utf16_prefix(&denied, 64), NON_ALPHANUMERIC);
        return Err(code.to_string().replace("%5F", "_"));
    }
    let code = query
        .code
        .filter(|code| !code.is_empty())
        .ok_or("missing_code")?;
    let verifier = verifier.ok_or_else(|| {
        tracing::warn!("workspace callback refused: missing or mismatched state");
        "invalid_state"
    })?;
    if let Some(blocker) = store.blocker(provider) {
        return Err(blocker.code().to_owned());
    }
    let uri = workspace::redirect_uri(&base_origin(&services.config), provider);
    store
        .connect(user_id, provider, code, verifier, uri)
        .await
        .map_err(|error| {
            let code = match error {
                WorkspaceError::NoRefreshToken => "no_refresh_token",
                WorkspaceError::EncryptionNotConfigured => "encryption_not_configured",
                _ => "connection_failed",
            };
            tracing::error!(%error, "a workspace connection failed");
            code.to_owned()
        })
}

async fn callback(
    State(state): Shared,
    auth: AuthUser,
    Path(name): Path<String>,
    Query(query): Query<Callback>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let services = admit(&state, &auth).await?;
    let result = match workspace::parse(&name) {
        Some(provider) => finish(services, &auth.user.id, provider, query, &headers).await,
        None => Err("unknown_provider".to_owned()),
    };
    let query = match result {
        Ok(()) => format!("connected={name}"),
        Err(code) => format!("error={code}"),
    };
    redirect(&console_page(services, &query), Some(&flow::clear_cookie()))
}

fn unavailable(status: StatusCode, code: &'static str, message: &str, error: &str) -> ApiError {
    tracing::error!(error, code, "a workspace request failed");
    ApiError::refused(status, code, message)
}

async fn connections(State(state): Shared, auth: AuthUser) -> Result<Response, ApiError> {
    let services = admit(&state, &auth).await?;
    let found = services.workspace.connections(&auth.user.id).await;
    found.map(private).map_err(|error| {
        unavailable(
            StatusCode::SERVICE_UNAVAILABLE,
            "CONNECTIONS_UNAVAILABLE",
            "Connections unavailable",
            &error.to_string(),
        )
    })
}

async fn disconnect(
    _: SameOrigin,
    State(state): Shared,
    auth: AuthUser,
    Path(name): Path<String>,
) -> Result<Response, ApiError> {
    let services = admit(&state, &auth).await?;
    let provider = workspace::parse(&name)
        .ok_or_else(|| ApiError::validation("UNKNOWN_PROVIDER", "Unknown provider"))?;
    let done = services.workspace.disconnect(&auth.user.id, provider).await;
    done.map(private).map_err(|error| {
        unavailable(
            StatusCode::SERVICE_UNAVAILABLE,
            "DISCONNECT_FAILED",
            "Could not disconnect",
            &error.to_string(),
        )
    })
}

#[derive(Deserialize)]
struct Window {
    days: Option<String>,
}

/// "You have not linked this account" is a normal answer, not an error.
async fn files(
    state: &AppState,
    auth: &AuthUser,
    provider: WorkspaceProvider,
    window: &Window,
) -> Result<Response, ApiError> {
    let services = admit(state, auth).await?;
    let store = &services.workspace;
    let answer = |reason: Option<ConnectionReason>, files| {
        private(WorkspaceFiles {
            ok: True,
            connected: reason.is_none(),
            reason,
            files,
        })
    };
    if let Some(blocker) = store.blocker(provider) {
        return Ok(answer(Some(blocker), Vec::new()));
    }
    let days = workspace::requested_days(window.days.as_deref());
    let listing = store.list_files(&auth.user.id, provider, days);
    let failure = match tokio::time::timeout(store.listing_deadline(), listing).await {
        Ok(Ok(files)) => return Ok(answer(None, files)),
        Ok(Err(WorkspaceError::NotConnected)) => {
            return Ok(answer(Some(ConnectionReason::NotConnected), Vec::new()));
        }
        Ok(Err(WorkspaceError::ReauthRequired)) => {
            return Ok(answer(Some(ConnectionReason::ReauthRequired), Vec::new()));
        }
        Ok(Err(error)) => error.to_string(),
        Err(_) => "the listing took too long".to_owned(),
    };
    Err(unavailable(
        StatusCode::BAD_GATEWAY,
        "SOURCE_UNAVAILABLE",
        "Source unavailable",
        &failure,
    ))
}

async fn drive(
    State(state): Shared,
    auth: AuthUser,
    Query(window): Query<Window>,
) -> Result<Response, ApiError> {
    files(&state, &auth, WorkspaceProvider::Google, &window).await
}

async fn sharepoint(
    State(state): Shared,
    auth: AuthUser,
    Query(window): Query<Window>,
) -> Result<Response, ApiError> {
    files(&state, &auth, WorkspaceProvider::Microsoft, &window).await
}

/// The routes, to be nested at [`MOUNT`].
pub fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/connect/{provider}", get(connect))
        .route("/callback/{provider}", get(callback))
        .route("/connections", get(connections))
        .route("/disconnect/{provider}", post(disconnect))
        .route("/drive", get(drive))
        .route("/sharepoint", get(sharepoint))
        .method_not_allowed_fallback(method_not_allowed)
        .layer(middleware::from_fn(reissue::reissue_cookie))
}
