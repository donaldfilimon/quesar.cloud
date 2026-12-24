//! `GET /api/v1/artifacts` and `/api/v1/artifacts/{id}`: read-only access with
//! an API key.
//!
//! A key reads its owner's artifacts and nothing else. It is accepted only as
//! a bearer token, never from a cookie or the URL, and the responses carry no
//! CORS headers, so no other site's page can read them. Refusals are
//! `{"error"}`.
// The refusals here are whole responses, returned once per request.
#![allow(clippy::result_large_err)]

use std::sync::Arc;

use axum::extract::{Path, State};
use axum::http::header::{
    AUTHORIZATION, CACHE_CONTROL, HeaderName, RETRY_AFTER, WWW_AUTHENTICATE, X_CONTENT_TYPE_OPTIONS,
};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use quesar_auth::AuthError;
use quesar_contract::Outcome;
use quesar_contract::studio::{DocumentContent, DocumentKind, StudioReason};
use quesar_services::console::Console;
use quesar_services::rate_limit::Bucket;
use serde_json::{Value, json};

use super::functions::console;
use super::{ApiError, method_not_allowed};
use crate::auth::AuthServices;
use crate::auth::extract::ClientIp;
use crate::router::AppState;

/// Where the routes are mounted.
pub const MOUNT: &str = "/api/v1";

fn reply(status: StatusCode, body: Value) -> Response {
    (
        status,
        [
            (CACHE_CONTROL, "no-store"),
            (X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        Json(body),
    )
        .into_response()
}

fn with(mut response: Response, name: HeaderName, value: &'static str) -> Response {
    response
        .headers_mut()
        .insert(name, axum::http::HeaderValue::from_static(value));
    response
}

fn unavailable() -> Response {
    reply(
        StatusCode::SERVICE_UNAVAILABLE,
        json!({ "error": "The API is not available right now." }),
    )
}

fn store_failure(_: AuthError) -> Response {
    tracing::error!("API key store failure");
    unavailable()
}

/// The token of the one `Authorization: Bearer <token>` header.
fn bearer(headers: &HeaderMap) -> Option<&str> {
    let mut values = headers.get_all(AUTHORIZATION).iter();
    let value = values.next()?.to_str().ok()?;
    if values.next().is_some() {
        return None;
    }
    let (scheme, token) = value.split_once(' ')?;
    scheme.eq_ignore_ascii_case("bearer").then_some(token)
}

async fn within_limit(
    services: &AuthServices,
    bucket: Bucket,
    subject: &str,
) -> Result<(), Response> {
    services
        .limit(bucket, subject)
        .await
        .map_err(|error| match error {
            ApiError::RateLimited { .. } => with(
                reply(
                    StatusCode::TOO_MANY_REQUESTS,
                    json!({ "error": "Too many requests." }),
                ),
                RETRY_AFTER,
                "60",
            ),
            _ => unavailable(),
        })
}

/// The console and the key's owner, or the refusal.
async fn authorize<'a>(
    state: &'a AppState,
    headers: &HeaderMap,
    ip: &ClientIp,
) -> Result<(Console<'a>, String), Response> {
    let services = state.auth_services().map_err(|_| unavailable())?;
    let console = console(state, services, "api/v1").map_err(|_| unavailable())?;
    if let Some(token) = bearer(headers)
        && let Some(owner) = console.key_owner(token).await.map_err(store_failure)?
    {
        within_limit(services, Bucket::Api, &owner).await?;
        return Ok((console, owner));
    }
    within_limit(services, Bucket::ApiRefused, &ip.subject(services)).await?;
    Err(with(
        reply(
            StatusCode::UNAUTHORIZED,
            json!({ "error": "Send a valid API key as a bearer token." }),
        ),
        WWW_AUTHENTICATE,
        "Bearer",
    ))
}

fn refused(reason: StudioReason, message: &str) -> Response {
    let status = match reason {
        StudioReason::NotFound => StatusCode::NOT_FOUND,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    };
    reply(status, json!({ "error": message }))
}

/// The key owner's artifacts, without bodies.
async fn list(
    State(state): State<Arc<AppState>>,
    ip: ClientIp,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let (console, owner) = authorize(&state, &headers, &ip).await?;
    let found = console
        .list_documents(&owner, Some(DocumentKind::Artifact))
        .await
        .map_err(store_failure)?;
    Ok(match found {
        Outcome::Done(list) => {
            let artifacts: Vec<Value> = list
                .documents
                .into_iter()
                .map(|item| {
                    json!({
                        "id": item.id, "title": item.title,
                        "projectId": item.project_id, "updatedAt": item.updated_at,
                    })
                })
                .collect();
            reply(StatusCode::OK, json!({ "artifacts": artifacts }))
        }
        Outcome::Refused(refusal) => refused(refusal.reason, &refusal.message),
    })
}

async fn read(
    State(state): State<Arc<AppState>>,
    ip: ClientIp,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    let (console, owner) = authorize(&state, &headers, &ip).await?;
    let found = console
        .read_document(&owner, DocumentKind::Artifact, &id)
        .await
        .map_err(store_failure)?;
    let document = match found {
        Outcome::Done(opened) => opened.document,
        Outcome::Refused(refusal) => return Err(refused(refusal.reason, &refusal.message)),
    };
    let DocumentContent::Artifact(artifact) = document.body else {
        return Err(unavailable());
    };
    Ok(reply(
        StatusCode::OK,
        json!({
            "id": document.id, "title": artifact.title, "format": artifact.format,
            "body": artifact.body, "projectId": document.project_id,
            "version": document.head, "updatedAt": document.updated_at,
        }),
    ))
}

/// The routes, to be nested at [`MOUNT`].
pub fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/artifacts", get(list))
        .route("/artifacts/{id}", get(read))
        .method_not_allowed_fallback(method_not_allowed)
}
