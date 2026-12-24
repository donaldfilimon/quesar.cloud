//! The signed-in user's studio and API keys. The rules are in
//! `quesar_services::studio`.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::response::Response;
use quesar_contract::ServerFunction;
use quesar_contract::console::IdInput;
use quesar_contract::studio::{
    CreateApiKey, CreateApiKeyInput, DeleteStudio, DocumentKind, DraftInterface,
    DraftInterfaceInput, ListApiKeys, ListStudio, RateLab, RateLabInput, ReadInterfaceData,
    ReadStudio, ReadStudioInput, RevokeApiKey, RunLab, RunLabInput, SaveStudio, SaveStudioInput,
    StepStudio, StepStudioInput,
};
use quesar_services::studio::Save;
use quesar_services::studio::keys::KEY_DAYS;

use super::conversations::uuid;
use super::{admit, bounded, console, input, input_up_to, store_error, trimmed};
use crate::api::{ApiError, FnRouter, error::ok};
use crate::auth::extract::AuthUser;
use crate::router::AppState;

type Shared = State<Arc<AppState>>;
type Reply = Result<Response, ApiError>;

/// Room for the largest document: 40,000 characters of up to 4 bytes each,
/// escaped, and its other fields.
const DOCUMENT_BODY_MAX: usize = 256 * 1024;

fn version(head: i32) -> Result<i32, ApiError> {
    if head > 0 {
        Ok(head)
    } else {
        Err(ApiError::validation(
            "INVALID_VERSION",
            "Reopen it, then try again.",
        ))
    }
}

async fn list(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, ListStudio::NAME)?
        .list_documents(&auth.user.id, None)
        .await
        .map(ok)
        .map_err(store_error::<ListStudio>)
}

async fn read(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: ReadStudioInput = input(request).await?;
    uuid(Some(&data.id))?;
    console(&state, services, ReadStudio::NAME)?
        .read_document(&auth.user.id, data.kind, &data.id)
        .await
        .map(ok)
        .map_err(store_error::<ReadStudio>)
}

async fn save(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: SaveStudioInput = input_up_to(request, DOCUMENT_BODY_MAX).await?;
    // Experiment results are written only by the server that ran them.
    if data.kind == DocumentKind::Experiment {
        return Err(ApiError::validation(
            "INVALID_KIND",
            "Experiments cannot be edited.",
        ));
    }
    uuid(data.id.as_deref())?;
    uuid(data.project_id.as_deref())?;
    let current = match (data.id.as_deref(), data.head) {
        (None, None) => None,
        (Some(id), Some(head)) => Some((id, version(head)?)),
        _ => {
            return Err(ApiError::validation(
                "INVALID_VERSION",
                "Reopen it, then try again.",
            ));
        }
    };
    let save = Save {
        kind: data.kind,
        current,
        project_id: data.project_id.as_deref(),
        content: data.content,
    };
    console(&state, services, SaveStudio::NAME)?
        .save_document(&auth.user.id, save)
        .await
        .map(ok)
        .map_err(store_error::<SaveStudio>)
}

async fn step(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: StepStudioInput = input(request).await?;
    uuid(Some(&data.id))?;
    let head = version(data.head)?;
    console(&state, services, StepStudio::NAME)?
        .step_document(&auth.user.id, data.kind, &data.id, head, data.direction)
        .await
        .map(ok)
        .map_err(store_error::<StepStudio>)
}

async fn delete(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let IdInput { id } = input(request).await?;
    uuid(Some(&id))?;
    console(&state, services, DeleteStudio::NAME)?
        .delete_document(&auth.user.id, &id)
        .await
        .map(ok)
        .map_err(store_error::<DeleteStudio>)
}

async fn draft(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: DraftInterfaceInput = input_up_to(request, DOCUMENT_BODY_MAX).await?;
    let request = trimmed(&data.request, 1, 2000)?;
    console(&state, services, DraftInterface::NAME)?
        .draft_interface(&auth.user.id, request, data.current)
        .await
        .map(ok)
        .map_err(store_error::<DraftInterface>)
}

async fn interface_data(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let IdInput { id } = input(request).await?;
    uuid(Some(&id))?;
    console(&state, services, ReadInterfaceData::NAME)?
        .interface_data(&auth.user.id, &id)
        .await
        .map(ok)
        .map_err(store_error::<ReadInterfaceData>)
}

async fn run_lab(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: RunLabInput = input_up_to(request, 64 * 1024).await?;
    let prompt = trimmed(&data.prompt, 1, 8000)?;
    if !(2..=3).contains(&data.agent_ids.len()) {
        return Err(ApiError::validation(
            "INVALID_AGENTS",
            "Choose two or three agents.",
        ));
    }
    for id in data.agent_ids.iter().chain(&data.project_id) {
        uuid(Some(id))?;
    }
    console(&state, services, RunLab::NAME)?
        .run_experiment(
            &auth.user.id,
            prompt,
            &data.agent_ids,
            data.project_id.as_deref(),
        )
        .await
        .map(ok)
        .map_err(store_error::<RunLab>)
}

async fn rate_lab(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: RateLabInput = input_up_to(request, 64 * 1024).await?;
    uuid(Some(&data.id))?;
    uuid(data.preferred.as_deref())?;
    uuid(data.project_id.as_deref())?;
    let head = version(data.head)?;
    console(&state, services, RateLab::NAME)?
        .rate_experiment(
            &auth.user.id,
            (&data.id, head),
            data.project_id.as_deref(),
            data.preferred,
            data.notes,
        )
        .await
        .map(ok)
        .map_err(store_error::<RateLab>)
}

async fn list_keys(State(state): Shared, auth: AuthUser) -> Reply {
    let services = admit(&state, &auth).await?;
    console(&state, services, ListApiKeys::NAME)?
        .list_keys(&auth.user.id)
        .await
        .map(ok)
        .map_err(store_error::<ListApiKeys>)
}

async fn create_key(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: CreateApiKeyInput = input(request).await?;
    let name = trimmed(&data.name, 1, 60)?;
    if !KEY_DAYS.contains(&data.days) {
        return Err(ApiError::validation(
            "INVALID_LIFETIME",
            "Choose 30, 90 or 365 days.",
        ));
    }
    console(&state, services, CreateApiKey::NAME)?
        .create_key(&auth.user.id, name, data.days)
        .await
        .map(ok)
        .map_err(store_error::<CreateApiKey>)
}

async fn revoke_key(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let id: IdInput = input(request).await?;
    let id = bounded(&id.id, 64)?;
    console(&state, services, RevokeApiKey::NAME)?
        .revoke_key(&auth.user.id, id)
        .await
        .map(ok)
        .map_err(store_error::<RevokeApiKey>)
}

pub(super) fn register(router: FnRouter) -> FnRouter {
    router
        .function::<ListStudio, _, _>(list)
        .function::<ReadStudio, _, _>(read)
        .function::<SaveStudio, _, _>(save)
        .function::<StepStudio, _, _>(step)
        .function::<DeleteStudio, _, _>(delete)
        .function::<DraftInterface, _, _>(draft)
        .function::<ReadInterfaceData, _, _>(interface_data)
        .function::<RunLab, _, _>(run_lab)
        .function::<RateLab, _, _>(rate_lab)
        .function::<ListApiKeys, _, _>(list_keys)
        .function::<CreateApiKey, _, _>(create_key)
        .function::<RevokeApiKey, _, _>(revoke_key)
}
