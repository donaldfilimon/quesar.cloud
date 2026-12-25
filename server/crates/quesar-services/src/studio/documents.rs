//! The sealed, versioned document store. Each change is one statement, and
//! `head` doubles as the optimistic lock: a stale tab cannot overwrite a newer
//! save.

use quesar_auth::AuthError;
use quesar_contract::studio::{
    AgentDocument, DocumentContent, DocumentKind, DocumentSummary, Step, StudioDocument,
    StudioList, StudioOpened, StudioReason, StudioResult,
};
use quesar_contract::{Done, Outcome, True};
use serde::Deserialize;
use serde_json::Value;
use time::OffsetDateTime;

use super::content::{parse, to_json};
use crate::console::{Console, is_id, iso};

pub const MAX_DOCUMENTS: i64 = 200;
pub const MAX_VERSIONS: i64 = 50;

pub(super) fn missing<T>() -> Outcome<T, StudioReason> {
    Outcome::refuse(StudioReason::NotFound, "That document no longer exists.")
}

pub(super) fn no_key<T>() -> Outcome<T, StudioReason> {
    Outcome::refuse(
        StudioReason::EncryptionNotConfigured,
        "Studio documents are off because encryption (APP_ENCRYPTION_KEY) is not configured.",
    )
}

fn unreadable<T>(message: &str) -> Outcome<T, StudioReason> {
    Outcome::refuse(StudioReason::Unreadable, message)
}

fn aad(id: &str, kind: DocumentKind, user_id: &str) -> String {
    format!("studio:{}:{id}:{user_id}", kind.name())
}

fn kind_of(name: &str) -> Option<DocumentKind> {
    serde_json::from_value(Value::from(name)).ok()
}

/// A save. Leave `current` empty to create; otherwise it is the document's id
/// and the `head` the caller last saw.
pub struct Save<'a> {
    pub kind: DocumentKind,
    pub current: Option<(&'a str, i32)>,
    pub project_id: Option<&'a str>,
    pub content: Value,
}

#[derive(sqlx::FromRow)]
struct Listed {
    id: String,
    kind: String,
    project_id: Option<String>,
    updated_at: OffsetDateTime,
    sealed: String,
}

#[derive(sqlx::FromRow)]
struct Opened {
    project_id: Option<String>,
    head: i32,
    updated_at: OffsetDateTime,
    sealed: String,
    can_undo: bool,
    can_redo: bool,
}

#[derive(Deserialize)]
struct Titled {
    title: String,
}

impl Console<'_> {
    pub async fn list_documents(
        &self,
        user_id: &str,
        kind: Option<DocumentKind>,
    ) -> Result<Outcome<StudioList, StudioReason>, AuthError> {
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        let rows = sqlx::query_as::<_, Listed>(
            "select d.id, d.kind, d.project_id, d.updated_at, v.sealed
             from studio_documents d
             join studio_versions v on v.document_id = d.id and v.version = d.head
             where d.user_id = $1 and ($2::text is null or d.kind = $2)
             order by d.updated_at desc, d.id limit $3",
        )
        .bind(user_id)
        .bind(kind.map(DocumentKind::name))
        .bind(MAX_DOCUMENTS)
        .fetch_all(self.pool)
        .await?;
        let documents = rows
            .into_iter()
            .filter_map(|row| {
                let kind = kind_of(&row.kind)?;
                Some(DocumentSummary {
                    // Listed without a title when it cannot be opened, so the
                    // owner can still delete it.
                    title: self
                        .sealing
                        .open(&row.sealed, &aad(&row.id, kind, user_id))
                        .ok()
                        .and_then(|text| serde_json::from_str::<Titled>(&text).ok())
                        .map(|content| content.title),
                    id: row.id,
                    kind,
                    project_id: row.project_id,
                    updated_at: iso(row.updated_at),
                })
            })
            .collect();
        Ok(Outcome::Done(StudioList {
            ok: True,
            documents,
        }))
    }

    pub async fn read_document(
        &self,
        user_id: &str,
        kind: DocumentKind,
        id: &str,
    ) -> Result<StudioResult, AuthError> {
        if !is_id(id) {
            return Ok(missing());
        }
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        let row = sqlx::query_as::<_, Opened>(
            "select d.project_id, d.head, d.updated_at, v.sealed,
               exists (select 1 from studio_versions o where o.document_id = d.id and o.version < d.head) as can_undo,
               exists (select 1 from studio_versions o where o.document_id = d.id and o.version > d.head) as can_redo
             from studio_documents d
             join studio_versions v on v.document_id = d.id and v.version = d.head
             where d.id = $1 and d.user_id = $2 and d.kind = $3",
        )
        .bind(id)
        .bind(user_id)
        .bind(kind.name())
        .fetch_optional(self.pool)
        .await?;
        let Some(row) = row else {
            return Ok(missing());
        };
        let Some(value) = self
            .sealing
            .open(&row.sealed, &aad(id, kind, user_id))
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
        else {
            tracing::error!("a studio document could not be decrypted");
            return Ok(unreadable("That document could not be decrypted."));
        };
        Ok(match parse(kind, value) {
            Ok(body) => Outcome::Done(StudioOpened {
                ok: True,
                document: StudioDocument {
                    id: id.to_owned(),
                    project_id: row.project_id,
                    head: row.head,
                    can_undo: row.can_undo,
                    can_redo: row.can_redo,
                    updated_at: iso(row.updated_at),
                    body,
                },
            }),
            Err(_) => unreadable("That document no longer matches its format."),
        })
    }

    /// The owner's agent: its instructions and tools never come from a client.
    pub async fn read_agent(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Outcome<AgentDocument, StudioReason>, AuthError> {
        Ok(
            match self.read_document(user_id, DocumentKind::Agent, id).await? {
                Outcome::Done(StudioOpened {
                    document:
                        StudioDocument {
                            body: DocumentContent::Agent(agent),
                            ..
                        },
                    ..
                }) => Outcome::Done(agent),
                Outcome::Done(_) => missing(),
                Outcome::Refused(refusal) => Outcome::Refused(refusal),
            },
        )
    }

    async fn owns_project(&self, user_id: &str, id: &str) -> Result<bool, AuthError> {
        Ok(sqlx::query_scalar(
            "select exists (select 1 from studio_documents
               where id = $1 and user_id = $2 and kind = 'project')",
        )
        .bind(id)
        .bind(user_id)
        .fetch_one(self.pool)
        .await?)
    }

    pub async fn save_document(
        &self,
        user_id: &str,
        save: Save<'_>,
    ) -> Result<StudioResult, AuthError> {
        let kind = save.kind;
        if !self.sealing.configured() {
            return Ok(no_key());
        }
        let content = match parse(kind, save.content) {
            Ok(content) => content,
            Err(message) => return Ok(Outcome::refuse(StudioReason::Invalid, message)),
        };
        if let Some(project) = save.project_id
            && (kind == DocumentKind::Project || !self.owns_project(user_id, project).await?)
        {
            return Ok(Outcome::refuse(
                StudioReason::Invalid,
                "Choose one of your own projects.",
            ));
        }
        let new_id = uuid::Uuid::new_v4().to_string();
        let id = save.current.map_or(new_id.as_str(), |(id, _)| id);
        if !is_id(id) {
            return Ok(missing());
        }
        let Some(sealed) = to_json(&content)
            .ok()
            .and_then(|text| self.sealing.seal(&text, &aad(id, kind, user_id)).ok())
        else {
            tracing::error!("a studio document could not be sealed");
            return Ok(no_key());
        };

        let Some((_, head)) = save.current else {
            let stored = sqlx::query(
                r#"with owner as (select id from "user" where id = $2 for share),
                 doc as (
                   insert into studio_documents
                     (id, user_id, kind, project_id, head, created_at, updated_at)
                   select $1, owner.id, $3, $4, 1, $6, $6 from owner
                   where (select count(*) from studio_documents where user_id = $2) < $7
                   returning id
                 )
                 insert into studio_versions (document_id, version, sealed, created_at)
                 select id, 1, $5, $6 from doc"#,
            )
            .bind(id)
            .bind(user_id)
            .bind(kind.name())
            .bind(save.project_id)
            .bind(sealed)
            .bind(self.now())
            .bind(MAX_DOCUMENTS)
            .execute(self.pool)
            .await?;
            if stored.rows_affected() == 0 {
                return Ok(Outcome::refuse(
                    StudioReason::Limit,
                    format!("You have {MAX_DOCUMENTS} documents. Delete one to add another."),
                ));
            }
            return self.read_document(user_id, kind, id).await;
        };

        // The new number is above every kept one, so it never collides with a
        // version this save drops.
        let stored = sqlx::query(
            "with doc as (
               update studio_documents set
                 head = (select max(version) + 1 from studio_versions where document_id = $1),
                 project_id = $4, updated_at = $6
               where id = $1 and user_id = $2 and kind = $3 and head = $7
               returning id, head
             ), dropped as (
               delete from studio_versions v using doc
               where v.document_id = doc.id and (v.version > $7 or v.version in (
                 select version from studio_versions
                 where document_id = $1 and version <= $7
                 order by version desc offset $8))
             )
             insert into studio_versions (document_id, version, sealed, created_at)
             select id, head, $5, $6 from doc",
        )
        .bind(id)
        .bind(user_id)
        .bind(kind.name())
        .bind(save.project_id)
        .bind(sealed)
        .bind(self.now())
        .bind(head)
        .bind(MAX_VERSIONS - 1)
        .execute(self.pool)
        .await?;
        if stored.rows_affected() == 0 {
            return self.stale_or_missing(user_id, kind, id).await;
        }
        self.read_document(user_id, kind, id).await
    }

    async fn stale_or_missing(
        &self,
        user_id: &str,
        kind: DocumentKind,
        id: &str,
    ) -> Result<StudioResult, AuthError> {
        match self.read_document(user_id, kind, id).await? {
            Outcome::Refused(refusal) if refusal.reason == StudioReason::NotFound => {
                Ok(Outcome::Refused(refusal))
            }
            _ => Ok(Outcome::refuse(
                StudioReason::Conflict,
                "This document changed somewhere else. Reopen it, then try again.",
            )),
        }
    }

    /// Undo or redo: moves `head` to the neighbouring kept version.
    pub async fn step_document(
        &self,
        user_id: &str,
        kind: DocumentKind,
        id: &str,
        head: i32,
        direction: Step,
    ) -> Result<StudioResult, AuthError> {
        if !is_id(id) {
            return Ok(missing());
        }
        let target = match direction {
            Step::Undo => {
                "select max(version) from studio_versions where document_id = $1 and version < $4"
            }
            Step::Redo => {
                "select min(version) from studio_versions where document_id = $1 and version > $4"
            }
        };
        let moved = sqlx::query(sqlx::AssertSqlSafe(format!(
            "update studio_documents set head = target.version, updated_at = $5
             from ({target}) as target (version)
             where id = $1 and user_id = $2 and kind = $3 and head = $4
               and target.version is not null"
        )))
        .bind(id)
        .bind(user_id)
        .bind(kind.name())
        .bind(head)
        .bind(self.now())
        .execute(self.pool)
        .await?;
        if moved.rows_affected() == 0 {
            return self.stale_or_missing(user_id, kind, id).await;
        }
        self.read_document(user_id, kind, id).await
    }

    /// Deletes every version. A deleted project's documents and conversations
    /// are kept and unlinked.
    pub async fn delete_document(
        &self,
        user_id: &str,
        id: &str,
    ) -> Result<Outcome<Done, StudioReason>, AuthError> {
        let deleted = sqlx::query("delete from studio_documents where id = $1 and user_id = $2")
            .bind(id)
            .bind(user_id)
            .execute(self.pool)
            .await?;
        Ok(if deleted.rows_affected() > 0 {
            Outcome::Done(Done { ok: True })
        } else {
            missing()
        })
    }
}
