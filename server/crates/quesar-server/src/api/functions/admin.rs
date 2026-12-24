//! The admin reads. The admin decision is made again on every call, from the
//! database and before the input is read; a refusal records nothing.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::response::Response;
use quesar_auth::admin::{AdminDecision, admin_decision_for};
use quesar_contract::console::{
    AdminAudits, AdminAuditsInput, AdminDeleteAudit, AdminReadAudit, AdminReason, AdminStatus,
    AdminTelemetry, AuditReason, DeleteAuditResult, GetAdminStatus, GetTelemetry, ListAudits,
    ListInquiries, PageInput, ReadAuditResult, ReasonedInput,
};
use quesar_contract::{Outcome, ServerFunction, True};

use super::console::ID_MAX;
use super::{admit, bounded, console, input, store_error};
use crate::api::{ApiError, FnRouter, error::ok};
use crate::auth::AuthServices;
use crate::auth::extract::AuthUser;
use crate::router::AppState;

type Shared = State<Arc<AppState>>;
type Reply = Result<Response, ApiError>;

const FORBIDDEN: &str = "Admin access required.";
const PAGE_MAX: u32 = 10_000;

pub(super) async fn decision<F: ServerFunction>(
    services: &AuthServices,
    auth: &AuthUser,
) -> Result<AdminDecision, ApiError> {
    admin_decision_for(&services.pool, &auth.user.id, &services.config.admin_emails)
        .await
        .map_err(store_error::<F>)
}

fn forbidden<T: serde::Serialize>() -> Response {
    ok(Outcome::<T, _>::refuse(AdminReason::Forbidden, FORBIDDEN))
}

async fn status(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    Ok(ok(
        match decision::<GetAdminStatus>(services, &auth).await? {
            AdminDecision::Admin => AdminStatus::Admin { admin: true },
            AdminDecision::NoAllowlist => AdminStatus::Refused {
                admin: false,
                reason: "no_allowlist",
            },
            AdminDecision::NotAllowlisted | AdminDecision::UnverifiedIdentity => {
                AdminStatus::Refused {
                    admin: false,
                    reason: "not_admin",
                }
            }
        },
    ))
}

async fn audits(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<ListAudits>(services, &auth).await?.is_admin() {
        return Ok(forbidden::<AdminAudits>());
    }
    let data: AdminAuditsInput = input(request).await?;
    let reason = bounded(&data.reason, 400)?;
    let user_id = data
        .user_id
        .as_deref()
        .map(|id| bounded(id, 200))
        .transpose()?;
    let found = console(&state, services, ListAudits::NAME)?
        .admin_list_audits(&auth.user.id, reason, user_id)
        .await
        .map_err(store_error::<ListAudits>)?;
    Ok(ok(match found {
        Outcome::Done(audits) => Outcome::Done(AdminAudits { ok: True, audits }),
        Outcome::Refused(refusal) => Outcome::Refused(refusal),
    }))
}

async fn read_audit(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<AdminReadAudit>(services, &auth)
        .await?
        .is_admin()
    {
        return Ok(ok(ReadAuditResult::refuse(
            AuditReason::Forbidden,
            FORBIDDEN,
        )));
    }
    let data: ReasonedInput = input(request).await?;
    let (id, reason) = (bounded(&data.id, ID_MAX)?, bounded(&data.reason, 400)?);
    console(&state, services, AdminReadAudit::NAME)?
        .admin_read_audit(&auth.user.id, id, reason)
        .await
        .map(ok)
        .map_err(store_error::<AdminReadAudit>)
}

async fn delete_audit(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<AdminDeleteAudit>(services, &auth)
        .await?
        .is_admin()
    {
        return Ok(ok(DeleteAuditResult::refuse(
            AuditReason::Forbidden,
            FORBIDDEN,
        )));
    }
    let data: ReasonedInput = input(request).await?;
    let (id, reason) = (bounded(&data.id, ID_MAX)?, bounded(&data.reason, 400)?);
    console(&state, services, AdminDeleteAudit::NAME)?
        .admin_delete_audit(&auth.user.id, id, reason)
        .await
        .map(ok)
        .map_err(store_error::<AdminDeleteAudit>)
}

async fn telemetry(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<GetTelemetry>(services, &auth).await?.is_admin() {
        return Ok(forbidden::<AdminTelemetry>());
    }
    let summary = console(&state, services, GetTelemetry::NAME)?
        .admin_telemetry()
        .await
        .map_err(store_error::<GetTelemetry>)?;
    Ok(ok(AdminTelemetry { ok: True, summary }))
}

async fn inquiries(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    if !decision::<ListInquiries>(services, &auth).await?.is_admin() {
        return Ok(forbidden::<()>());
    }
    let PageInput { page } = input(request).await?;
    if !(1..=PAGE_MAX).contains(&page) {
        return Err(ApiError::validation("INVALID_PAGE", "Choose a valid page."));
    }
    console(&state, services, ListInquiries::NAME)?
        .admin_inquiries(page)
        .await
        .map(ok)
        .map_err(store_error::<ListInquiries>)
}

pub(super) fn register(router: FnRouter) -> FnRouter {
    router
        .function::<GetAdminStatus, _, _>(status)
        .function::<ListAudits, _, _>(audits)
        .function::<AdminReadAudit, _, _>(read_audit)
        .function::<AdminDeleteAudit, _, _>(delete_audit)
        .function::<GetTelemetry, _, _>(telemetry)
        .function::<ListInquiries, _, _>(inquiries)
}
