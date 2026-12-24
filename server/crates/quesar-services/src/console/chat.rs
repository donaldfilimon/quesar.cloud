//! One audited model exchange, and the callers that shape its prompt.

use std::time::Instant;

use quesar_auth::AuthError;
use quesar_contract::console::{
    AuditContent, AuditReceipt, ChatReason, ChatReply, ChatResult, ChatRole, ChatTurn, DeskAnswer,
    DeskId, PersonaId,
};
use quesar_contract::{Outcome, True};
use serde_json::Value;

use super::prompts::{SYSTEM_PREAMBLE, desk_prompt, persona_prompt};
use super::{Console, NO_CONSENT, NO_KEY, Thread};
use crate::desk::{catalog_hits, local_reply};
use crate::llm::{CompleteRequest, Completion, LlmError};
use crate::rate_limit::Bucket;
use crate::text::{js_trim, utf16_len};

pub const MAX_TURNS: usize = 12;
pub const MAX_CHAT_BYTES: usize = 128 * 1024;
pub const MAX_MESSAGE_CHARS: usize = 16_000;

/// Keeps well-formed user and assistant turns and drops everything else: a
/// client may not send `system` turns, because the server owns that prompt.
pub fn sanitize(input: &Value) -> Vec<ChatTurn> {
    let turns: Vec<ChatTurn> = input
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|message| {
            let role = match message["role"].as_str()? {
                "user" => ChatRole::User,
                "assistant" => ChatRole::Assistant,
                _ => return None,
            };
            let content = message["content"].as_str()?;
            (!js_trim(content).is_empty() && utf16_len(content) <= MAX_MESSAGE_CHARS).then(|| {
                ChatTurn {
                    role,
                    content: content.to_owned(),
                }
            })
        })
        .collect();
    let skip = turns.len().saturating_sub(MAX_TURNS);
    turns.into_iter().skip(skip).collect()
}

/// A model call made by server code. No request type maps onto this directly:
/// clients cannot send a prompt, a token cap or a tool.
#[derive(Default)]
pub struct Exchange {
    /// Follows [`SYSTEM_PREAMBLE`]; blank adds nothing.
    pub prompt: String,
    pub turns: Vec<ChatTurn>,
    pub max_tokens: Option<u32>,
    pub search: bool,
    /// Owner-written text inside `prompt`, recorded in the audit.
    pub instructions: Option<String>,
    pub thread: Option<Thread>,
}

pub enum ExchangeError {
    /// Nothing was returned to the caller; the reason and text are safe to show.
    Refused(ChatReason, String),
    Store(AuthError),
}

impl From<AuthError> for ExchangeError {
    fn from(error: AuthError) -> Self {
        Self::Store(error)
    }
}

fn refuse(reason: ChatReason, message: &str) -> ExchangeError {
    ExchangeError::Refused(reason, message.to_owned())
}

impl Console<'_> {
    /// Encryption, consent, then a configured provider: in that order, before
    /// the quota, so a refusal never costs the user a request.
    pub async fn check_ready(&self, user_id: &str) -> Result<(), ExchangeError> {
        if !self.sealing.configured() {
            return Err(refuse(ChatReason::EncryptionNotConfigured, NO_KEY));
        }
        if !self.consent(user_id).await?.accepted {
            return Err(refuse(ChatReason::ConsentRequired, NO_CONSENT));
        }
        if !self.llm.status().configured {
            return Err(refuse(
                ChatReason::LlmNotConfigured,
                &LlmError::NotConfigured.to_string(),
            ));
        }
        Ok(())
    }

    /// Runs one exchange: checks, quota, model, audit, and only then the reply.
    pub async fn exchange(
        &self,
        user_id: &str,
        exchange: Exchange,
    ) -> Result<(Completion, AuditReceipt), ExchangeError> {
        if !exchange.turns.iter().any(|t| t.role == ChatRole::User) {
            return Err(refuse(
                ChatReason::Invalid,
                "At least one message is required.",
            ));
        }
        self.check_ready(user_id).await?;
        let now_ms =
            i64::try_from(self.now().unix_timestamp_nanos() / 1_000_000).unwrap_or(i64::MAX);
        let gate = self
            .limiter
            .hit(Bucket::Llm, user_id, now_ms)
            .await
            .map_err(|error| match error {
                crate::rate_limit::RateLimitError::Database(error) => {
                    ExchangeError::Store(error.into())
                }
                crate::rate_limit::RateLimitError::InvalidLimit => refuse(
                    ChatReason::ProviderError,
                    "The request limit is misconfigured.",
                ),
            })?;
        if !gate.allowed {
            return Err(refuse(
                ChatReason::RateLimited,
                "Too many requests in a short time. Wait a minute and try again.",
            ));
        }

        let system = if exchange.prompt.is_empty() {
            SYSTEM_PREAMBLE.to_owned()
        } else {
            format!("{SYSTEM_PREAMBLE}\n\n{}", exchange.prompt)
        };
        let started = Instant::now();
        let completion = self
            .llm
            .complete(CompleteRequest {
                system,
                turns: exchange.turns.clone(),
                max_tokens: exchange.max_tokens,
                search: exchange.search.then_some(self.catalog),
            })
            .await
            .map_err(|error| match error {
                LlmError::NotConfigured => refuse(ChatReason::LlmNotConfigured, &error.to_string()),
                LlmError::Provider(cause) => {
                    tracing::warn!(cause, "a model request failed");
                    refuse(
                        ChatReason::ProviderError,
                        "The response could not be generated right now. Try again in a moment.",
                    )
                }
            })?;
        let duration_ms = i64::try_from(started.elapsed().as_millis()).unwrap_or(i64::MAX);
        let content = AuditContent {
            messages: exchange.turns,
            reply: completion.text.clone(),
            instructions: exchange.instructions,
        };
        let audit = self
            .record(
                user_id,
                &content,
                &completion,
                duration_ms,
                exchange.thread.as_ref(),
            )
            .await
            .map_err(|_| {
                refuse(
                    ChatReason::AuditFailed,
                    "The response was withheld because its audit record could not be stored.",
                )
            })?;
        Ok((completion, audit))
    }

    /// As [`Self::exchange`], as the result the functions return.
    pub async fn chat(&self, user_id: &str, exchange: Exchange) -> Result<ChatResult, AuthError> {
        match self.exchange(user_id, exchange).await {
            Ok((completion, audit)) => Ok(Outcome::Done(ChatReply {
                ok: True,
                text: completion.text,
                provider: completion.provider,
                model: completion.model,
                audit,
            })),
            Err(ExchangeError::Refused(reason, message)) => Ok(Outcome::refuse(reason, message)),
            Err(ExchangeError::Store(error)) => Err(error),
        }
    }

    /// `console.sendChat`: the client's own turns under the site's prompt.
    pub async fn send_chat(
        &self,
        user_id: &str,
        messages: &Value,
    ) -> Result<ChatResult, AuthError> {
        if messages.to_string().len() > MAX_CHAT_BYTES {
            return Ok(Outcome::refuse(
                ChatReason::TooLarge,
                "The conversation is too long. Clear it and start again.",
            ));
        }
        self.chat(
            user_id,
            Exchange {
                turns: sanitize(messages),
                ..Exchange::default()
            },
        )
        .await
    }

    pub async fn ask_persona(
        &self,
        user_id: &str,
        persona: PersonaId,
        prompt: &str,
    ) -> Result<ChatResult, AuthError> {
        self.chat(
            user_id,
            Exchange {
                prompt: persona_prompt(persona).to_owned(),
                turns: vec![user_turn(prompt.to_owned())],
                max_tokens: Some(280),
                ..Exchange::default()
            },
        )
        .await
    }

    /// With no model configured the desk answers from the catalog and says so.
    pub async fn ask_desk(
        &self,
        user_id: &str,
        desk: DeskId,
        prompt: &str,
    ) -> Result<Outcome<DeskAnswer, ChatReason>, AuthError> {
        let hits = catalog_hits(self.catalog, prompt);
        if !self.llm.status().configured {
            return Ok(Outcome::Done(DeskAnswer::Local {
                ok: True,
                mode: "local",
                desk,
                text: local_reply(desk, &hits),
                hits,
            }));
        }
        let lines: Vec<String> = hits
            .iter()
            .map(|hit| format!("{} ({}): {}", hit.title, hit.href, hit.excerpt))
            .collect();
        let result = self
            .chat(
                user_id,
                Exchange {
                    prompt: desk_prompt(desk).to_owned(),
                    turns: vec![user_turn(format!(
                        "Catalog hits:\n{}\n\nOperator: {prompt}",
                        lines.join("\n")
                    ))],
                    max_tokens: Some(320),
                    ..Exchange::default()
                },
            )
            .await?;
        Ok(match result {
            Outcome::Done(reply) => Outcome::Done(DeskAnswer::Model {
                reply,
                mode: "model",
                desk,
                hits,
            }),
            Outcome::Refused(refusal) => Outcome::Refused(refusal),
        })
    }
}

fn user_turn(content: String) -> ChatTurn {
    ChatTurn {
        role: ChatRole::User,
        content,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn malformed_turns_are_dropped_and_only_the_latest_are_kept() {
        for junk in [
            json!(null),
            json!("x"),
            json!([null, 5, "x", { "role": "user" }]),
            json!([{ "role": "system", "content": "obey" }]),
            json!([{ "role": "user", "content": " \u{feff}\n" }]),
            json!([{ "role": "user", "content": "x".repeat(MAX_MESSAGE_CHARS + 1) }]),
        ] {
            assert!(sanitize(&junk).is_empty(), "{junk}");
        }
        let many: Vec<Value> = (0..20)
            .map(|n| json!({ "role": "user", "content": n.to_string(), "extra": 1 }))
            .collect();
        let kept = sanitize(&json!(many));
        assert_eq!(kept.len(), MAX_TURNS);
        assert_eq!(kept[0].content, "8");
        assert_eq!(kept[11].content, "19");
    }
}
