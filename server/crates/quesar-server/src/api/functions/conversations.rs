//! The signed-in user's conversation history.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::response::Response;
use quesar_contract::ServerFunction;
use quesar_contract::console::IdInput;
use quesar_contract::conversations::{
    DeleteConversation, FileConversation, FileConversationInput, ListConversations,
    ListConversationsInput, ReadConversation, SearchConversations, SearchConversationsInput,
};
use quesar_services::console::{Filter, is_id};

use super::console::ID_MAX;
use super::{admit, bounded, console, input, store_error, trimmed};
use crate::api::{ApiError, FnRouter, error::ok};
use crate::auth::extract::AuthUser;
use crate::router::AppState;

type Shared = State<Arc<AppState>>;
type Reply = Result<Response, ApiError>;

/// An optional id that must be a UUID when present.
pub(super) fn uuid(id: Option<&str>) -> Result<(), ApiError> {
    if id.is_none_or(is_id) {
        Ok(())
    } else {
        Err(ApiError::validation("INVALID_ID", "Choose a valid item."))
    }
}

async fn list(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: ListConversationsInput = input(request).await?;
    uuid(data.project_id.as_deref())?;
    let filter = Filter {
        surface: data.surface,
        project_id: data.project_id.as_deref(),
        ids: None,
    };
    console(&state, services, ListConversations::NAME)?
        .list_conversations(&auth.user.id, filter)
        .await
        .map(ok)
        .map_err(store_error::<ListConversations>)
}

async fn read(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: IdInput = input(request).await?;
    let id = bounded(&data.id, ID_MAX)?;
    console(&state, services, ReadConversation::NAME)?
        .read_conversation(&auth.user.id, id)
        .await
        .map(ok)
        .map_err(store_error::<ReadConversation>)
}

async fn file(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: FileConversationInput = input(request).await?;
    uuid(Some(&data.id))?;
    uuid(data.project_id.as_deref())?;
    console(&state, services, FileConversation::NAME)?
        .file_conversation(&auth.user.id, &data.id, data.project_id.as_deref())
        .await
        .map(ok)
        .map_err(store_error::<FileConversation>)
}

async fn delete(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: IdInput = input(request).await?;
    let id = bounded(&data.id, ID_MAX)?;
    console(&state, services, DeleteConversation::NAME)?
        .delete_conversation(&auth.user.id, id)
        .await
        .map(ok)
        .map_err(store_error::<DeleteConversation>)
}

async fn search(State(state): Shared, auth: AuthUser, request: Request) -> Reply {
    let services = admit(&state, &auth).await?;
    let data: SearchConversationsInput = input(request).await?;
    let query = trimmed(&data.query, 2, 200)?;
    console(&state, services, SearchConversations::NAME)?
        .search_conversations(&auth.user.id, data.surface, query)
        .await
        .map(ok)
        .map_err(store_error::<SearchConversations>)
}

pub(super) fn register(router: FnRouter) -> FnRouter {
    router
        .function::<ListConversations, _, _>(list)
        .function::<ReadConversation, _, _>(read)
        .function::<FileConversation, _, _>(file)
        .function::<DeleteConversation, _, _>(delete)
        .function::<SearchConversations, _, _>(search)
}
