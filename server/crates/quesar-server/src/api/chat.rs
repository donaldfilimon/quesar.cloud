//! `POST /api/chat`: the chat the desk, console, persona and agent surfaces
//! share, answering in the AI SDK's UI message stream format
//! (`src/lib/server/chat.server.ts`).
//!
//! A plain route, not a server function, so it makes the same-origin, sign-in
//! and size checks itself and refuses as `{"error","reason"}`. The model's
//! text is held until its sealed audit is stored; only then is any of it sent.
//! A provider or audit failure is an `error` part in a 200 stream, which is
//! what the client's transport expects once a request was accepted.
// The refusals here are whole responses, returned once per request.
#![allow(clippy::result_large_err)]

use std::fmt::Write as _;
use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderName, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router, middleware};
use quesar_auth::AuthError;
use quesar_contract::console::{ChatReason, ChatRole, ChatTurn, DeskId, PersonaId};
use quesar_contract::conversations::ChatSurface;
use quesar_contract::studio::{AgentTool, StudioReason};
use quesar_contract::{Outcome, Refusal};
use quesar_services::console::{
    AGENT_PROMPT, Exchange, ExchangeError, MAX_CHAT_BYTES, Thread, desk_prompt, is_id,
    persona_prompt, sanitize,
};
use quesar_services::desk::{catalog_hits, local_reply};
use quesar_services::llm::LlmError;
use quesar_services::text::js_trim;
use serde::Deserialize;
use serde_json::{Value, json};

use super::functions::{admit, console};
use super::{ApiError, method_not_allowed};
use crate::auth::extract::{AuthUser, SameOrigin};
use crate::auth::reissue;
use crate::body_limit::read_body_limited;
use crate::router::AppState;

/// Where the route is mounted.
pub const MOUNT: &str = "/api/chat";

const UNREADABLE: &str = "The conversation could not be read.";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatBody {
    messages: Vec<Value>,
    #[serde(default)]
    surface: ChatSurface,
    #[serde(default)]
    desk: DeskId,
    #[serde(default)]
    persona: PersonaId,
    agent_id: Option<String>,
    conversation_id: Option<String>,
}

fn refuse(status: StatusCode, message: &str, reason: Option<&str>) -> Response {
    let mut body = json!({ "error": message });
    if let Some(reason) = reason {
        body["reason"] = json!(reason);
    }
    (status, [(CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

fn refuse_api(error: &ApiError) -> Response {
    let reason = matches!(error, ApiError::RateLimited { .. }).then_some("rate_limited");
    refuse(error.status(), error.message(), reason)
}

fn unavailable(_: AuthError) -> Response {
    tracing::error!("chat store failure");
    refuse_api(&ApiError::Unavailable)
}

/// The text of a UI message: its `text` parts joined and trimmed.
fn text_of(message: &Value) -> String {
    let text: String = message["parts"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|part| part["type"] == "text")
        .filter_map(|part| part["text"].as_str())
        .collect();
    js_trim(&text).to_owned()
}

/// Whole parts as server-sent events, in the AI SDK's v1 format.
fn stream(parts: &[Value]) -> Response {
    let mut body = String::new();
    for part in parts {
        let _ = write!(body, "data: {part}\n\n");
    }
    body.push_str("data: [DONE]\n\n");
    (
        [
            (CONTENT_TYPE, "text/event-stream"),
            (CACHE_CONTROL, "no-cache"),
            (HeaderName::from_static("x-accel-buffering"), "no"),
            (
                HeaderName::from_static("x-vercel-ai-ui-message-stream"),
                "v1",
            ),
        ],
        body,
    )
        .into_response()
}

fn text_parts(text: &str) -> Vec<Value> {
    let id = uuid::Uuid::new_v4().to_string();
    vec![
        json!({ "type": "text-start", "id": id }),
        json!({ "type": "text-delta", "id": id, "delta": text }),
        json!({ "type": "text-end", "id": id }),
    ]
}

/// The response for a refused exchange.
fn refusal(error: ExchangeError) -> Response {
    let (reason, message) = match error {
        ExchangeError::Store(error) => return unavailable(error),
        ExchangeError::Refused(reason, message) => (reason, message),
    };
    let (status, name) = match reason {
        ChatReason::ProviderError | ChatReason::AuditFailed => {
            return stream(&[json!({ "type": "error", "errorText": message })]);
        }
        ChatReason::Invalid => (StatusCode::BAD_REQUEST, "invalid"),
        ChatReason::TooLarge => (StatusCode::PAYLOAD_TOO_LARGE, "too_large"),
        ChatReason::ConsentRequired => (StatusCode::FORBIDDEN, "consent_required"),
        ChatReason::RateLimited => (StatusCode::TOO_MANY_REQUESTS, "rate_limited"),
        ChatReason::EncryptionNotConfigured => {
            (StatusCode::SERVICE_UNAVAILABLE, "encryption_not_configured")
        }
        ChatReason::LlmNotConfigured => (StatusCode::SERVICE_UNAVAILABLE, "llm_not_configured"),
    };
    refuse(status, &message, Some(name))
}

/// The response when the agent cannot be used.
fn no_agent(refusal: &Refusal<StudioReason>) -> Response {
    let (status, reason) = match refusal.reason {
        StudioReason::NotFound => (StatusCode::NOT_FOUND, "not_found"),
        _ => (StatusCode::SERVICE_UNAVAILABLE, "unreadable"),
    };
    refuse(status, &refusal.message, Some(reason))
}

/// Reads the body, or says why not.
async fn read(request: Request) -> Result<ChatBody, Response> {
    let too_large = || {
        refuse(
            StatusCode::PAYLOAD_TOO_LARGE,
            "The conversation is too long. Clear it and start again.",
            Some("too_large"),
        )
    };
    let invalid = || refuse(StatusCode::BAD_REQUEST, UNREADABLE, Some("invalid"));
    let (parts, body) = request.into_parts();
    let bytes = read_body_limited(&parts.headers, body, 2 * MAX_CHAT_BYTES)
        .await
        .map_err(|_| too_large())?;
    let value: Value = serde_json::from_slice(&bytes).map_err(|_| invalid())?;
    if value.to_string().len() > MAX_CHAT_BYTES {
        return Err(too_large());
    }
    if !value.is_object() {
        return Err(invalid());
    }
    let body: ChatBody = serde_json::from_value(value).map_err(|_| invalid())?;
    let ids = [&body.conversation_id, &body.agent_id];
    if ids.into_iter().flatten().any(|id| !is_id(id)) {
        return Err(invalid());
    }
    Ok(body)
}

async fn chat(
    State(state): State<Arc<AppState>>,
    origin: Result<SameOrigin, ApiError>,
    auth: Result<AuthUser, ApiError>,
    request: Request,
) -> Result<Response, Response> {
    origin.map_err(|error| refuse_api(&error))?;
    let auth = auth.map_err(|error| refuse_api(&error))?;
    let services = admit(&state, &auth)
        .await
        .map_err(|error| refuse_api(&error))?;
    let body = read(request).await?;
    let user_id = auth.user.id.as_str();

    let turns: Vec<ChatTurn> = body
        .messages
        .iter()
        .filter_map(|message| {
            let role = match message["role"].as_str()? {
                "user" => ChatRole::User,
                "assistant" => ChatRole::Assistant,
                _ => return None,
            };
            Some(ChatTurn {
                role,
                content: text_of(message),
            })
        })
        .collect();
    // The model gets exactly the turns the audit seals.
    let turns = sanitize(&json!(turns));
    let Some(question) = turns
        .iter()
        .rfind(|turn| turn.role == ChatRole::User)
        .map(|turn| turn.content.clone())
    else {
        return Err(refuse(
            StatusCode::BAD_REQUEST,
            "At least one message is required.",
            Some("invalid"),
        ));
    };

    let console = console(&state, services, "chat").map_err(|error| refuse_api(&error))?;
    let desk = (body.surface == ChatSurface::Desk).then_some(body.desk);
    let catalog = |mode: &str, desk: DeskId, text: Option<&str>| {
        let hits = catalog_hits(console.catalog, &question);
        let mut parts = text_parts(&text.map_or_else(|| local_reply(desk, &hits), str::to_owned));
        parts.push(json!({
            "type": "data-catalog",
            "data": { "hits": hits, "mode": mode, "desk": desk },
        }));
        parts
    };
    if !console.llm.status().configured {
        return match desk {
            Some(desk) => Ok(stream(&catalog("local", desk, None))),
            None => Err(refuse(
                StatusCode::SERVICE_UNAVAILABLE,
                &LlmError::NotConfigured.to_string(),
                Some("llm_not_configured"),
            )),
        };
    }

    // The user's own document, read by their id: a client never sends an
    // agent's instructions or tools. Checked after consent, before the quota.
    let mut instructions = None;
    let mut search = desk.is_some();
    let (prompt, max_tokens, variant) = match body.surface {
        ChatSurface::Desk => (
            desk_prompt(body.desk).to_owned(),
            320,
            Some(body.desk.name().to_owned()),
        ),
        ChatSurface::Persona => (
            persona_prompt(body.persona).to_owned(),
            280,
            Some(body.persona.name().to_owned()),
        ),
        ChatSurface::Console => (String::new(), 900, None),
        ChatSurface::Agent => {
            console.check_ready(user_id).await.map_err(refusal)?;
            let id = body.agent_id.unwrap_or_default();
            let agent = match console.read_agent(user_id, &id).await {
                Ok(Outcome::Done(agent)) => agent,
                Ok(Outcome::Refused(refusal)) => return Err(no_agent(&refusal)),
                Err(error) => return Err(unavailable(error)),
            };
            search = agent.tools.contains(&AgentTool::SearchCatalog);
            let prompt = format!("{AGENT_PROMPT}\n\n{}", agent.instructions);
            instructions = Some(agent.instructions);
            (prompt, 900, Some(id))
        }
    };
    let (completion, audit) = console
        .exchange(
            user_id,
            Exchange {
                prompt,
                turns,
                max_tokens: Some(max_tokens),
                search,
                instructions,
                thread: body.conversation_id.map(|conversation_id| Thread {
                    conversation_id,
                    surface: body.surface,
                    variant,
                }),
            },
        )
        .await
        .map_err(refusal)?;

    let mut parts = match desk {
        Some(desk) => catalog("model", desk, Some(&completion.text)),
        None => text_parts(&completion.text),
    };
    // After the text and before the catalog, as the TypeScript sends it.
    parts.insert(3, json!({ "type": "data-audit", "data": audit }));
    Ok(stream(&parts))
}

/// The route, to be nested at [`MOUNT`].
pub fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/", post(chat))
        .method_not_allowed_fallback(method_not_allowed)
        .layer(middleware::from_fn(reissue::reissue_cookie))
}
