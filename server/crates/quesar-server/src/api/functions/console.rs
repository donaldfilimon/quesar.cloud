//! Chat, consent, the user's own audits and usage, and the desk and persona
//! calls. The rules are in `quesar_services::console`.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::response::Response;
use quesar_contract::ServerFunction;
use quesar_contract::console::{
    AcceptConsent, AcceptConsentInput, AskDesk, AskDeskInput, AskPersona, AskPersonaInput,
    DeleteMyAudit, GetConsoleStatus, GetMyUsage, IdInput, ListMyAudits, ReadAuditInput,
    ReadMyAudit, SendChat, SendChatInput, WithdrawConsent,
};
use quesar_services::console::MAX_CHAT_BYTES;

use super::{admit, bounded, console, input, input_up_to, store_error, trimmed};
use crate::api::{ApiError, FnRouter, error::ok};
use crate::auth::extract::AuthUser;
use crate::router::AppState;

type Shared = State<Arc<AppState>>;
type Reply = Result<Response, ApiError>;

pub(super) const ID_MAX: usize = 64;
/// Twice the chat cap: a body over it is refused unread, one under it is
/// measured as compact JSON.
const CHAT_BODY_MAX: usize = 2 * MAX_CHAT_BYTES;

async fn status(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, GetConsoleStatus::NAME)?
        .status(&auth.user.id)
        .await
        .map(ok)
        .map_err(store_error::<GetConsoleStatus>)
}

async fn accept_consent(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: AcceptConsentInput = input(request).await?;
    let version = bounded(&data.policy_version, ID_MAX)?;
    console(&state, services, AcceptConsent::NAME)?
        .accept_consent(&auth.user.id, version)
        .await
        .map(ok)
        .map_err(store_error::<AcceptConsent>)
}

async fn withdraw_consent(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, WithdrawConsent::NAME)?
        .withdraw_consent(&auth.user.id)
        .await
        .map(ok)
        .map_err(store_error::<WithdrawConsent>)
}

async fn send_chat(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: SendChatInput = input_up_to(request, CHAT_BODY_MAX).await?;
    console(&state, services, SendChat::NAME)?
        .send_chat(&auth.user.id, &data.messages)
        .await
        .map(ok)
        .map_err(store_error::<SendChat>)
}

async fn my_usage(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, GetMyUsage::NAME)?
        .usage(&auth.user.id)
        .await
        .map(ok)
        .map_err(store_error::<GetMyUsage>)
}

async fn list_audits(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, ListMyAudits::NAME)?
        .list_audits(&auth.user.id)
        .await
        .map(ok)
        .map_err(store_error::<ListMyAudits>)
}

async fn read_audit(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: ReadAuditInput = input(request).await?;
    let id = bounded(&data.id, ID_MAX)?;
    console(&state, services, ReadMyAudit::NAME)?
        .read_audit(&auth.user.id, id, data.download)
        .await
        .map(ok)
        .map_err(store_error::<ReadMyAudit>)
}

async fn delete_audit(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: IdInput = input(request).await?;
    let id = bounded(&data.id, ID_MAX)?;
    console(&state, services, DeleteMyAudit::NAME)?
        .delete_audit(&auth.user.id, id)
        .await
        .map(ok)
        .map_err(store_error::<DeleteMyAudit>)
}

async fn ask_persona(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: AskPersonaInput = input(request).await?;
    let prompt = trimmed(&data.prompt, 1, 1600)?;
    console(&state, services, AskPersona::NAME)?
        .ask_persona(&auth.user.id, data.persona, prompt)
        .await
        .map(ok)
        .map_err(store_error::<AskPersona>)
}

async fn ask_desk(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: AskDeskInput = input(request).await?;
    let prompt = trimmed(&data.prompt, 1, 1200)?;
    console(&state, services, AskDesk::NAME)?
        .ask_desk(&auth.user.id, data.desk, prompt)
        .await
        .map(ok)
        .map_err(store_error::<AskDesk>)
}

pub(super) fn register(router: FnRouter) -> FnRouter {
    router
        .function::<GetConsoleStatus, _, _>(status)
        .function::<AcceptConsent, _, _>(accept_consent)
        .function::<WithdrawConsent, _, _>(withdraw_consent)
        .function::<SendChat, _, _>(send_chat)
        .function::<GetMyUsage, _, _>(my_usage)
        .function::<ListMyAudits, _, _>(list_audits)
        .function::<ReadMyAudit, _, _>(read_audit)
        .function::<DeleteMyAudit, _, _>(delete_audit)
        .function::<AskPersona, _, _>(ask_persona)
        .function::<AskDesk, _, _>(ask_desk)
}
