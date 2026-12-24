//! Conversation history, rebuilt from the user's own sealed audits.
//!
//! Audits that share a `conversation_id` are one conversation; each adds its
//! last user message and its reply. Nothing is stored twice, so audit expiry,
//! deletion and account deletion cover history with no extra rule. Another
//! user's conversation is indistinguishable from none.

use std::collections::HashSet;

use quesar_auth::AuthError;
use quesar_contract::console::{AuditContent, ChatRole};
use quesar_contract::conversations::{
    ChatSurface, ConversationDeleted, ConversationMatches, ConversationMessage, ConversationOpened,
    ConversationReason, ConversationRecord, ConversationSummary, Conversations,
};
use quesar_contract::{Done, Outcome, True};
use time::OffsetDateTime;

use super::audits::{Access, Actor};
use super::{Console, is_id, iso};
use crate::text::{is_js_whitespace, utf16_len, utf16_prefix};

type Answer<T> = Result<Outcome<T, ConversationReason>, AuthError>;

const LIST_LIMIT: i64 = 50;
const SEARCH_AUDITS: usize = 1000;
const TITLE_CHARS: usize = 80;

fn no_key<T>() -> Outcome<T, ConversationReason> {
    Outcome::refuse(
        ConversationReason::EncryptionNotConfigured,
        "Audit encryption is not configured, so conversations cannot be opened.",
    )
}

fn not_found<T>() -> Outcome<T, ConversationReason> {
    Outcome::refuse(
        ConversationReason::NotFound,
        "That conversation no longer exists.",
    )
}

fn invalid<T>() -> Outcome<T, ConversationReason> {
    Outcome::refuse(
        ConversationReason::Invalid,
        "That conversation could not be opened.",
    )
}

fn question(content: &AuditContent) -> &str {
    content
        .messages
        .iter()
        .rfind(|turn| turn.role == ChatRole::User)
        .map_or("", |turn| &turn.content)
}

/// Runs of whitespace become one space, cut to `max` UTF-16 units.
fn title(text: &str) -> String {
    let text = text
        .split(is_js_whitespace)
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    if utf16_len(&text) <= TITLE_CHARS {
        return text;
    }
    format!("{}…", utf16_prefix(&text, TITLE_CHARS - 1).trim_end())
}

/// Which of the user's conversations to list. `None` does not narrow.
#[derive(Default)]
pub struct Filter<'a> {
    pub surface: Option<ChatSurface>,
    pub project_id: Option<&'a str>,
    pub ids: Option<&'a [String]>,
}

#[derive(sqlx::FromRow)]
struct ThreadRow {
    conversation_id: String,
    project_id: Option<String>,
    surface: String,
    variant: Option<String>,
    exchanges: i32,
    updated_at: OffsetDateTime,
    id: String,
    sealed: String,
}

#[derive(sqlx::FromRow)]
struct TurnRow {
    id: String,
    sealed: String,
    surface: String,
    variant: Option<String>,
}

impl Console<'_> {
    fn listing<'a>(user_id: &'a str, reason: Option<&'a str>) -> Access<'a> {
        Access {
            audit_id: None,
            actor_id: user_id,
            actor: Actor::User,
            action: "list",
            reason,
        }
    }

    pub async fn list_conversations(
        &self,
        user_id: &str,
        filter: Filter<'_>,
    ) -> Answer<Conversations> {
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        let access = Self::listing(user_id, None);
        self.log(access, "requested").await?;
        let rows = sqlx::query_as::<_, ThreadRow>(
            "with mine as (
               select id, conversation_id, surface, variant, sealed, created_at, seq, project_id
               from conversation_audits
               where user_id = $1 and expires_at > $2 and conversation_id is not null
                 and ($3::text is null or surface = $3)
                 and ($4::text[] is null or conversation_id = any($4))
                 and ($5::text is null or project_id = $5)
             ), threads as (
               select conversation_id, count(*)::int as exchanges, max(created_at) as updated_at
               from mine group by conversation_id order by max(created_at) desc limit $6
             )
             select distinct on (threads.updated_at, threads.conversation_id)
               threads.conversation_id, threads.exchanges, threads.updated_at,
               mine.id, mine.surface, mine.variant, mine.sealed, mine.project_id
             from threads join mine on mine.conversation_id = threads.conversation_id
             order by threads.updated_at desc, threads.conversation_id, mine.seq",
        )
        .bind(user_id)
        .bind(self.now())
        .bind(filter.surface.map(ChatSurface::name))
        .bind(filter.ids)
        .bind(filter.project_id)
        .bind(LIST_LIMIT)
        .fetch_all(self.pool)
        .await?;
        self.log(access, "succeeded").await?;
        let conversations = rows
            .into_iter()
            .map(|row| ConversationSummary {
                title: self
                    .open_audit(&row.sealed, &row.id, user_id)
                    .map(|content| title(question(&content))),
                id: row.conversation_id,
                surface: row.surface,
                variant: row.variant,
                exchanges: row.exchanges,
                updated_at: iso(row.updated_at),
                project_id: row.project_id,
            })
            .collect();
        Ok(Outcome::Done(Conversations {
            ok: True,
            conversations,
        }))
    }

    /// The text is sealed, so the database cannot search it: the newest audits
    /// are opened here instead.
    pub async fn search_conversations(
        &self,
        user_id: &str,
        surface: ChatSurface,
        query: &str,
    ) -> Answer<ConversationMatches> {
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        let needle = query.to_lowercase();
        let access = Self::listing(user_id, Some("history search"));
        self.log(access, "requested").await?;
        let rows: Vec<(String, String, String)> = sqlx::query_as(
            "select id, sealed, conversation_id from conversation_audits
             where user_id = $1 and surface = $2 and conversation_id is not null and expires_at > $3
             order by seq desc limit $4",
        )
        .bind(user_id)
        .bind(surface.name())
        .bind(self.now())
        .bind(SEARCH_AUDITS as i64 + 1)
        .fetch_all(self.pool)
        .await?;
        let mut ids = HashSet::new();
        for (id, sealed, conversation) in rows.iter().take(SEARCH_AUDITS) {
            if ids.contains(conversation) {
                continue;
            }
            // One sealed under a lost key cannot match.
            if let Some(content) = self.open_audit(sealed, id, user_id)
                && format!("{}\n{}", question(&content), content.reply)
                    .to_lowercase()
                    .contains(&needle)
            {
                ids.insert(conversation.clone());
            }
        }
        self.log(access, "succeeded").await?;
        let ids: Vec<String> = ids.into_iter().collect();
        let filter = Filter {
            surface: Some(surface),
            ids: Some(&ids),
            ..Filter::default()
        };
        Ok(match self.list_conversations(user_id, filter).await? {
            Outcome::Done(list) => Outcome::Done(ConversationMatches {
                ok: True,
                conversations: list.conversations,
                complete: rows.len() <= SEARCH_AUDITS,
            }),
            Outcome::Refused(refusal) => Outcome::Refused(refusal),
        })
    }

    pub async fn read_conversation(&self, user_id: &str, id: &str) -> Answer<ConversationOpened> {
        if !is_id(id) {
            return Ok(invalid());
        }
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        // One statement logs the read of every audit it opens.
        let rows = sqlx::query_as::<_, TurnRow>(
            r#"with mine as (
                 select id, sealed, surface, variant, seq from conversation_audits
                 where user_id = $1 and conversation_id = $2 and expires_at > $3
               ), logged as (
                 insert into audit_access_events
                   (audit_id, actor_user_id, actor_type, action, outcome, occurred_at)
                 select mine.id, u.id, 'user', 'read', 'requested', $3
                 from (select id from "user" where id = $1 for share) u, mine
               )
               select id, sealed, surface, variant from mine order by seq"#,
        )
        .bind(user_id)
        .bind(id)
        .bind(self.now())
        .fetch_all(self.pool)
        .await?;
        let Some(first) = rows.first() else {
            return Ok(not_found());
        };
        let (surface, variant) = (first.surface.clone(), first.variant.clone());
        let messages: Option<Vec<ConversationMessage>> = rows
            .iter()
            .map(|row| {
                let content = self.open_audit(&row.sealed, &row.id, user_id)?;
                Some([
                    ConversationMessage {
                        id: format!("{}-user", row.id),
                        role: ChatRole::User,
                        text: question(&content).to_owned(),
                    },
                    ConversationMessage {
                        id: format!("{}-assistant", row.id),
                        role: ChatRole::Assistant,
                        text: content.reply,
                    },
                ])
            })
            .collect::<Option<Vec<_>>>()
            .map(|pairs| pairs.into_iter().flatten().collect());
        let audits: Vec<&str> = rows.iter().map(|row| row.id.as_str()).collect();
        sqlx::query(
            r#"insert into audit_access_events
                 (audit_id, actor_user_id, actor_type, action, outcome, occurred_at)
               select a.id, u.id, 'user', 'read', $3, $4
               from (select id from "user" where id = $1 for share) u, unnest($2::text[]) as a(id)"#,
        )
        .bind(user_id)
        .bind(audits)
        .bind(if messages.is_some() {
            "succeeded"
        } else {
            "failed"
        })
        .bind(self.now())
        .execute(self.pool)
        .await?;
        let Some(messages) = messages else {
            tracing::error!("a conversation could not be decrypted");
            return Ok(Outcome::refuse(
                ConversationReason::Undecryptable,
                "That conversation could not be decrypted.",
            ));
        };
        Ok(Outcome::Done(ConversationOpened {
            ok: True,
            conversation: ConversationRecord {
                id: id.to_owned(),
                surface,
                variant,
                messages,
            },
        }))
    }

    /// Files a conversation under one of the owner's projects, or under none.
    pub async fn file_conversation(
        &self,
        user_id: &str,
        id: &str,
        project_id: Option<&str>,
    ) -> Answer<Done> {
        if !is_id(id) {
            return Ok(invalid());
        }
        let filed = sqlx::query(
            "update conversation_audits set project_id = $3
             where user_id = $1 and conversation_id = $2 and expires_at > $4
               and ($3::text is null or exists (
                 select 1 from studio_documents
                 where id = $3 and user_id = $1 and kind = 'project'))",
        )
        .bind(user_id)
        .bind(id)
        .bind(project_id)
        .bind(self.now())
        .execute(self.pool)
        .await?;
        Ok(if filed.rows_affected() > 0 {
            Outcome::Done(Done { ok: True })
        } else {
            not_found()
        })
    }

    /// Deletes the conversation's audits and logs each in the same statement.
    pub async fn delete_conversation(
        &self,
        user_id: &str,
        id: &str,
    ) -> Answer<ConversationDeleted> {
        if !is_id(id) {
            return Ok(invalid());
        }
        let deleted = sqlx::query(
            r#"with owner as (select id from "user" where id = $1 for share),
             gone as (
               delete from conversation_audits
               where user_id = $1 and conversation_id = $2 and exists (select 1 from owner)
               returning id
             )
             insert into audit_access_events
               (audit_id, actor_user_id, actor_type, action, outcome, occurred_at)
             select id, $1, 'user', 'delete', 'succeeded', $3 from gone"#,
        )
        .bind(user_id)
        .bind(id)
        .bind(self.now())
        .execute(self.pool)
        .await?
        .rows_affected();
        Ok(if deleted > 0 {
            Outcome::Done(ConversationDeleted { ok: True, deleted })
        } else {
            not_found()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn titles_are_one_short_line() {
        assert_eq!(title("  a\n\t b\u{feff} "), "a b");
        assert_eq!(title(&"x".repeat(80)), "x".repeat(80));
        assert_eq!(title(&"x".repeat(81)), format!("{}…", "x".repeat(79)));
        assert_eq!(
            title(&format!("{} {}", "x".repeat(78), "y".repeat(9))),
            format!("{}…", "x".repeat(78))
        );
    }
}
