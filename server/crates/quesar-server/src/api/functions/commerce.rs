//! Pilot invoices (`src/lib/commerce.ts`). Each operation runs in its own
//! task: a browser that goes away must not abandon a lock or a commit.

use std::future::Future;
use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::response::Response;
use quesar_contract::ServerFunction;
use quesar_contract::commerce::{
    AdminSettleCommerceOrder, CancelCommerceOrder, CancelCommerceOrderInput, CreatePilotOrder,
    CreatePilotOrderInput, ListCommerceOrders, SettleCommerceOrderInput,
};
use quesar_services::commerce::{CommerceError, CommerceRepository};
use quesar_services::console::is_id;
use quesar_services::rate_limit::Bucket;
use serde::Serialize;

use super::admin::decision;
use super::{admit, input};
use crate::api::{ApiError, FnRouter, error::ok};
use crate::auth::AuthServices;
use crate::auth::extract::AuthUser;
use crate::router::AppState;

type Shared = State<Arc<AppState>>;
type Reply = Result<Response, ApiError>;

/// The repository, once everything an invoice depends on is configured.
fn configured(
    state: &AppState,
    services: &AuthServices,
) -> Result<Arc<CommerceRepository>, ApiError> {
    let missing = match &services.commerce {
        None => "Invoicing requires a configured persistent WDBX ledger.",
        Some(_) if !state.signed_in().sealing.configured() => {
            "Invoice encryption is not configured."
        }
        Some(_) if !state.public.commerce.configured => {
            "Invoicing requires configured persistent authentication."
        }
        Some(commerce) => return Ok(commerce.clone()),
    };
    Err(ApiError::refused(
        StatusCode::SERVICE_UNAVAILABLE,
        "COMMERCE_NOT_CONFIGURED",
        missing,
    ))
}

fn refusal(function: &str, error: CommerceError) -> ApiError {
    let (status, code) = match error {
        CommerceError::InvalidReference => {
            return ApiError::validation("INVALID_PAYMENT_REFERENCE", error.to_string());
        }
        // What is wrong with the host is for its operator.
        CommerceError::Operator(_) => return ApiError::internal(function, error),
        CommerceError::InvoiceUnavailable => (StatusCode::CONFLICT, "INVOICE_UNAVAILABLE"),
        CommerceError::RequestUnavailable => (StatusCode::CONFLICT, "INVOICE_REQUEST_UNAVAILABLE"),
        CommerceError::AccountUnavailable => (StatusCode::CONFLICT, "ACCOUNT_UNAVAILABLE"),
        CommerceError::Busy => (StatusCode::SERVICE_UNAVAILABLE, "COMMERCE_BUSY"),
        CommerceError::Unconfirmed => (StatusCode::SERVICE_UNAVAILABLE, "COMMERCE_UNCONFIRMED"),
        CommerceError::LedgerUnavailable => (StatusCode::SERVICE_UNAVAILABLE, "LEDGER_UNAVAILABLE"),
        CommerceError::Capacity => (StatusCode::SERVICE_UNAVAILABLE, "CAPACITY_REACHED"),
    };
    ApiError::refused(status, code, error.to_string())
}

async fn finish<F: ServerFunction, T: Serialize + Send + 'static>(
    operation: impl Future<Output = Result<T, CommerceError>> + Send + 'static,
) -> Reply {
    tokio::spawn(operation)
        .await
        .map_err(|error| ApiError::internal(F::NAME, error))?
        .map(ok)
        .map_err(|error| refusal(F::NAME, error))
}

async fn create(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: CreatePilotOrderInput = input(request).await?;
    if !is_id(&data.idempotency_key) {
        return Err(ApiError::InvalidBody);
    }
    let commerce = configured(&state, services)?;
    services
        .limit(Bucket::CommerceCreate, &auth.user.id)
        .await?;
    finish::<CreatePilotOrder, _>(async move {
        commerce.create(&auth.user.id, &data.idempotency_key).await
    })
    .await
}

async fn list(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    let commerce = configured(&state, services)?;
    finish::<ListCommerceOrders, _>(async move { commerce.list(&auth.user.id).await }).await
}

async fn cancel(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: CancelCommerceOrderInput = input(request).await?;
    if !is_id(&data.order_id) {
        return Err(ApiError::InvalidBody);
    }
    let commerce = configured(&state, services)?;
    finish::<CancelCommerceOrder, _>(
        async move { commerce.cancel(&auth.user.id, &data.order_id).await },
    )
    .await
}

/// The admin decision comes before the input, as for the admin reads.
async fn settle(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<AdminSettleCommerceOrder>(services, &auth)
        .await?
        .is_admin()
    {
        return Err(ApiError::refused(
            StatusCode::FORBIDDEN,
            "ADMIN_REQUIRED",
            "Administrator access required.",
        ));
    }
    let data: SettleCommerceOrderInput = input(request).await?;
    if !is_id(&data.order_id) {
        return Err(ApiError::InvalidBody);
    }
    let commerce = configured(&state, services)?;
    finish::<AdminSettleCommerceOrder, _>(async move {
        commerce
            .settle(&auth.user.id, &data.order_id, &data.payment_reference)
            .await
    })
    .await
}

pub(super) fn register(router: FnRouter) -> FnRouter {
    router
        .function::<CreatePilotOrder, _, _>(create)
        .function::<ListCommerceOrders, _, _>(list)
        .function::<CancelCommerceOrder, _, _>(cancel)
        .function::<AdminSettleCommerceOrder, _, _>(settle)
}
