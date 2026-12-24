//! The public and signed-in server functions.

mod admin;
mod billing;
mod commerce;
pub mod config;
mod console;
mod conversations;
pub mod inquiries;
mod profile;
mod studio;
mod workspace;

use axum::extract::Request;
use quesar_auth::AuthError;
use quesar_contract::ServerFunction;
use quesar_services::console::Console;
use quesar_services::rate_limit::Bucket;
use quesar_services::text::{js_trim, utf16_len};
use serde::de::DeserializeOwned;

use super::body::{FN_BODY_MAX, read_value};
use super::{ApiError, FnRouter};
use crate::auth::AuthServices;
use crate::auth::extract::AuthUser;
use crate::router::AppState;

/// Count the request after session authentication and before parsing its input.
pub async fn admit<'a>(state: &'a AppState, auth: &AuthUser) -> Result<&'a AuthServices, ApiError> {
    let services = state.auth_services()?;
    services.limit(Bucket::AuthGeneral, &auth.user.id).await?;
    Ok(services)
}

/// The console over this request's services; `function` names it in the log.
pub fn console<'a>(
    state: &'a AppState,
    services: &'a AuthServices,
    function: &str,
) -> Result<Console<'a>, ApiError> {
    let signed_in = state.signed_in();
    Ok(Console {
        pool: &services.pool,
        sealing: &signed_in.sealing,
        llm: signed_in.llm.as_ref(),
        limiter: &services.limiter,
        catalog: signed_in
            .catalog
            .map_err(|cause| ApiError::internal(function, cause))?,
        clock: services.clock.as_ref(),
    })
}

/// A function's input, which must be a JSON object.
async fn input<T: DeserializeOwned>(request: Request) -> Result<T, ApiError> {
    input_up_to(request, FN_BODY_MAX).await
}

async fn input_up_to<T: DeserializeOwned>(request: Request, max: usize) -> Result<T, ApiError> {
    let (parts, body) = request.into_parts();
    let value = read_value(&parts.headers, body, max).await?;
    if !value.is_object() {
        return Err(ApiError::InvalidBody);
    }
    serde_json::from_value(value).map_err(|_| ApiError::InvalidBody)
}

/// Text of at most `max` UTF-16 units, without U+0000 (Postgres cannot store it).
fn bounded(value: &str, max: usize) -> Result<&str, ApiError> {
    if utf16_len(value) > max || value.contains('\0') {
        return Err(ApiError::validation(
            "INVALID_TEXT",
            "A value is too long or contains an unsupported character.",
        ));
    }
    Ok(value)
}

/// As [`bounded`], trimmed and of at least `min` units.
fn trimmed(value: &str, min: usize, max: usize) -> Result<&str, ApiError> {
    let value = bounded(js_trim(value), max)?;
    if utf16_len(value) < min {
        return Err(ApiError::validation(
            "INVALID_TEXT",
            "A required value is missing or too short.",
        ));
    }
    Ok(value)
}

/// The database refused. Driver details can hold column values, so only the
/// function is logged.
fn store_error<F: ServerFunction>(_: AuthError) -> ApiError {
    tracing::error!(function = F::NAME, "console store failure");
    ApiError::Unavailable
}

/// Mounts every function of this module.
pub fn register(router: FnRouter) -> FnRouter {
    let router = config::register(router);
    let router = inquiries::register(router);
    let router = workspace::register(router);
    let router = profile::register(router);
    let router = billing::register(router);
    let router = console::register(router);
    let router = conversations::register(router);
    let router = studio::register(router);
    let router = commerce::register(router);
    admin::register(router)
}
