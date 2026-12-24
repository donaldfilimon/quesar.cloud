//! Generated interfaces: a model proposes a document, and a saved one reads
//! its owner's data through the registered sources only.

use quesar_auth::AuthError;
use quesar_contract::console::{ChatReason, ChatRole, ChatTurn};
use quesar_contract::studio::{
    ActionId, DocumentContent, DocumentKind, DraftFailure, DraftReason, FeedItem, FeedSource,
    InterfaceData, InterfaceDataRead, InterfaceDocument, InterfaceDraft, MetricSource,
    StudioDocument, StudioOpened, StudioReason,
};
use quesar_contract::{Outcome, Refusal, True};
use serde_json::Value;
use time::OffsetDateTime;

use super::content::{parse, sources_of, to_json};
use super::documents::missing;
use crate::console::{Console, Exchange, Filter, iso};
use crate::text::{utf16_len, utf16_prefix};

const MAX_DRAFT_CHARS: usize = 12_000;

fn describe<T: Copy>(all: &[T], id: fn(T) -> &'static str, label: fn(T) -> &'static str) -> String {
    all.iter()
        .map(|entry| format!("\"{}\" ({})", id(*entry), label(*entry)))
        .collect::<Vec<_>>()
        .join(", ")
}

fn system_prompt() -> String {
    format!(
        r#"You design one page as a JSON document. Reply with the JSON object only, no prose and no code fence.
Shape: {{"schemaVersion":1,"title":string,"root":Component[]}}.
Components, with exactly these keys:
{{"type":"stack","children":Component[]}}
{{"type":"grid","columns":2|3,"children":Component[]}}
{{"type":"heading","text":string}}
{{"type":"text","text":string}}
{{"type":"callout","tone":"info"|"warning","text":string}}
{{"type":"list","items":string[]}}
{{"type":"metric","source":one of {metrics}}}
{{"type":"feed","source":one of {feeds},"limit":1-10}}
{{"type":"action","action":one of {actions}}}
At most 60 components, nested at most 4 deep. Never write statistics, results or claims about the user's data as text: use a metric or feed. If the request needs something that is not listed, leave it out and say so in one callout."#,
        metrics = describe(MetricSource::ALL, MetricSource::id, MetricSource::label),
        feeds = describe(FeedSource::ALL, FeedSource::id, FeedSource::label),
        actions = describe(ActionId::ALL, ActionId::id, ActionId::label),
    )
}

/// The text without a surrounding Markdown code fence.
fn unfenced(text: &str) -> &str {
    let text = text.trim();
    let text = text.strip_prefix("```").map_or(text, |rest| {
        rest.strip_prefix("json").unwrap_or(rest).trim_start()
    });
    text.strip_suffix("```").unwrap_or(text).trim_end()
}

fn interface(value: Value) -> Result<InterfaceDocument, String> {
    match parse(DocumentKind::Interface, value)? {
        DocumentContent::Interface(document) => Ok(document),
        _ => Err("Not an interface.".to_owned()),
    }
}

impl Console<'_> {
    /// Returns a validated draft and saves nothing; the owner previews it,
    /// then saves.
    pub async fn draft_interface(
        &self,
        user_id: &str,
        request: &str,
        current: Option<Value>,
    ) -> Result<Outcome<InterfaceDraft, DraftReason>, AuthError> {
        let chat = |reason, message: String| {
            Outcome::Refused(Refusal::new(DraftReason::Chat(reason), message))
        };
        let content = match current {
            None => format!("Request: {request}"),
            Some(value) => {
                let document = match interface(value) {
                    Ok(document) => document,
                    Err(message) => return Ok(chat(ChatReason::Invalid, message)),
                };
                let json = to_json(&DocumentContent::Interface(document)).unwrap_or_default();
                if utf16_len(&json) > MAX_DRAFT_CHARS {
                    return Ok(chat(
                        ChatReason::TooLarge,
                        "This interface is too large to change with a prompt. Edit it directly."
                            .to_owned(),
                    ));
                }
                format!("Current document:\n{json}\n\nChange it as follows: {request}")
            }
        };
        let exchange = Exchange {
            prompt: system_prompt(),
            turns: vec![ChatTurn {
                role: ChatRole::User,
                content,
            }],
            max_tokens: Some(2400),
            ..Exchange::default()
        };
        let reply = match self.chat(user_id, exchange).await? {
            Outcome::Done(reply) => reply,
            Outcome::Refused(refusal) => return Ok(chat(refusal.reason, refusal.message)),
        };
        let draft = serde_json::from_str(unfenced(&reply.text))
            .ok()
            .and_then(|value| interface(value).ok());
        Ok(match draft {
            Some(document) => Outcome::Done(InterfaceDraft {
                ok: True,
                document,
                provider: reply.provider,
                model: reply.model,
            }),
            None => Outcome::refuse(
                DraftReason::Draft(DraftFailure::InvalidDraft),
                "The model's draft was not a valid interface, so it was discarded. Try again.",
            ),
        })
    }

    /// Data for a saved interface: only the sources it names, only the owner's
    /// rows.
    pub async fn interface_data(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Outcome<InterfaceDataRead, StudioReason>, AuthError> {
        let document = match self
            .read_document(user_id, DocumentKind::Interface, id)
            .await?
        {
            Outcome::Done(StudioOpened {
                document:
                    StudioDocument {
                        body: DocumentContent::Interface(document),
                        ..
                    },
                ..
            }) => document,
            Outcome::Done(_) => return Ok(missing()),
            Outcome::Refused(refusal) => return Ok(Outcome::Refused(refusal)),
        };
        let (metrics, feeds) = sources_of(&document);
        let mut data = InterfaceData::default();
        for source in metrics {
            let figure = self.metric(user_id, source).await?;
            data.metrics.insert(source, figure);
        }
        for (source, limit) in feeds {
            if let Some(items) = self.feed(user_id, source, limit).await? {
                data.feeds.insert(source, items);
            }
        }
        Ok(Outcome::Done(InterfaceDataRead { ok: True, data }))
    }

    async fn metric(&self, user_id: &str, source: MetricSource) -> Result<i32, AuthError> {
        let query = match source {
            MetricSource::Conversations => {
                "select count(distinct conversation_id)::int from conversation_audits
                 where user_id = $1 and expires_at > $2"
            }
            MetricSource::Exchanges => {
                "select count(*)::int from conversation_audits
                 where user_id = $1 and expires_at > $2"
            }
            MetricSource::Artifacts => {
                "select count(*)::int from studio_documents
                 where user_id = $1 and kind = 'artifact' and $2::timestamptz is not null"
            }
            MetricSource::Agents => {
                "select count(*)::int from studio_documents
                 where user_id = $1 and kind = 'agent' and $2::timestamptz is not null"
            }
            MetricSource::Notes => {
                "select count(*)::int from field_notes
                 where user_id = $1 and $2::timestamptz is not null"
            }
        };
        Ok(sqlx::query_scalar(query)
            .bind(user_id)
            .bind(self.now())
            .fetch_one(self.pool)
            .await?)
    }

    /// `None` when the source cannot be read (no encryption key).
    async fn feed(
        &self,
        user_id: &str,
        source: FeedSource,
        limit: u8,
    ) -> Result<Option<Vec<FeedItem>>, AuthError> {
        let titled = |id, title: Option<String>, at| FeedItem {
            id,
            label: title.unwrap_or_else(|| "Cannot be decrypted".to_owned()),
            at,
        };
        let items: Vec<FeedItem> = match source {
            FeedSource::Notes => {
                let rows: Vec<(i64, String, OffsetDateTime)> = sqlx::query_as(
                    "select id::int8, body, created_at from field_notes
                     where user_id = $1 order by created_at desc, id desc limit $2",
                )
                .bind(user_id)
                .bind(i64::from(limit))
                .fetch_all(self.pool)
                .await?;
                rows.into_iter()
                    .map(|(id, body, at)| FeedItem {
                        id: id.to_string(),
                        label: utf16_prefix(&body, 160).to_owned(),
                        at: iso(at),
                    })
                    .collect()
            }
            FeedSource::Artifacts => {
                match self
                    .list_documents(user_id, Some(DocumentKind::Artifact))
                    .await?
                {
                    Outcome::Done(list) => list
                        .documents
                        .into_iter()
                        .map(|row| titled(row.id, row.title, row.updated_at))
                        .collect(),
                    Outcome::Refused(_) => return Ok(None),
                }
            }
            FeedSource::Conversations => {
                match self.list_conversations(user_id, Filter::default()).await? {
                    Outcome::Done(list) => list
                        .conversations
                        .into_iter()
                        .map(|row| titled(row.id, row.title, row.updated_at))
                        .collect(),
                    Outcome::Refused(_) => return Ok(None),
                }
            }
        };
        Ok(Some(items.into_iter().take(limit.into()).collect()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fences_are_removed() {
        for text in ["{}", "```json\n{}\n```", "```\n{}```", " {} \n```"] {
            assert_eq!(unfenced(text), "{}", "{text:?}");
        }
    }

    #[test]
    fn the_prompt_is_the_typescript_one_with_every_registered_name() {
        let prompt = system_prompt();
        let source = include_str!("../../../../../src/lib/server/interface.server.ts");
        for line in prompt.lines().filter(|line| !line.contains("one of")) {
            assert!(source.contains(line), "{line}");
        }
        assert!(prompt.contains(r#""notes.count" (Field notes)}"#));
        assert!(prompt.contains(r#""open.desk" (Open the desk)"#));
    }
}
