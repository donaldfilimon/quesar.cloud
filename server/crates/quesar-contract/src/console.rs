//! The console: model status, consent, chat, the user's own audits and usage,
//! the desk and persona calls, and the admin reads.

use serde::ser::SerializeMap;
use serde::{Deserialize, Serialize, Serializer};
use serde_json::Value;
use ts_rs::TS;

use crate::{Done, NoInput, Outcome, True, function};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ChatRole {
    User,
    Assistant,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ChatTurn {
    pub role: ChatRole,
    pub content: String,
}

/// What an audit seals, in this field order (the digest covers the text).
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AuditContent {
    pub messages: Vec<ChatTurn>,
    pub reply: String,
    /// An agent's owner-written instructions, as sent. The site's own prompts
    /// are not recorded.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub instructions: Option<String>,
}

#[derive(Debug, Clone, Serialize, TS)]
pub struct LlmStatus {
    pub configured: bool,
    pub provider: Option<&'static str>,
    pub model: Option<&'static str>,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ChatConsent {
    pub policy_version: &'static str,
    pub accepted: bool,
    pub consented_at: Option<String>,
    pub withdrawn_at: Option<String>,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AuditPolicy {
    pub version: &'static str,
    pub retention_days: u16,
}

#[derive(Debug, Serialize, TS)]
pub struct ConsoleStatus {
    pub llm: LlmStatus,
    pub encryption: bool,
    pub consent: ChatConsent,
    pub policy: AuditPolicy,
}

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AcceptConsentInput {
    pub policy_version: String,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ConsentReason {
    StalePolicy,
}

#[derive(Debug, Serialize, TS)]
pub struct ConsentAccepted {
    pub ok: True,
    pub consent: ChatConsent,
}

/// `messages` stays untyped: malformed turns are dropped, not refused.
#[derive(Deserialize, TS)]
pub struct SendChatInput {
    #[serde(default)]
    #[ts(as = "Vec<ChatTurn>")]
    pub messages: Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ChatReason {
    Invalid,
    TooLarge,
    EncryptionNotConfigured,
    ConsentRequired,
    LlmNotConfigured,
    RateLimited,
    ProviderError,
    AuditFailed,
}

#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AuditReceipt {
    pub id: String,
    pub created_at: String,
    pub expires_at: String,
}

#[derive(Debug, Serialize, TS)]
pub struct ChatReply {
    pub ok: True,
    pub text: String,
    pub provider: &'static str,
    pub model: &'static str,
    pub audit: AuditReceipt,
}

pub type ChatResult = Outcome<ChatReply, ChatReason>;

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AuditSummary {
    pub id: String,
    pub user_id: String,
    pub provider: String,
    pub model: String,
    pub policy_version: String,
    pub created_at: String,
    pub expires_at: String,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AuditRecord {
    #[serde(flatten)]
    pub summary: AuditSummary,
    pub content_digest: String,
    pub content: AuditContent,
}

#[derive(Deserialize, TS)]
pub struct ReadAuditInput {
    pub id: String,
    #[serde(default)]
    #[ts(optional, as = "Option<bool>")]
    pub download: bool,
}

#[derive(Deserialize, TS)]
pub struct IdInput {
    pub id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum AuditReason {
    Invalid,
    NotFound,
    EncryptionNotConfigured,
    Undecryptable,
    Forbidden,
}

#[derive(Serialize, TS)]
pub struct AuditOpened {
    pub ok: True,
    pub audit: AuditRecord,
}

pub type ReadAuditResult = Outcome<AuditOpened, AuditReason>;
pub type DeleteAuditResult = Outcome<Done, AuditReason>;

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct UsageGroup {
    pub provider: String,
    pub model: String,
    /// Null for requests outside a conversation.
    #[ts(type = "\"desk\" | \"console\" | \"persona\" | \"agent\" | null")]
    pub surface: Option<String>,
    pub exchanges: i32,
    /// Exchanges whose token counts the provider reported.
    pub measured: i32,
    pub input_tokens: f64,
    pub output_tokens: f64,
    /// Mean model time in milliseconds. Null when none was recorded.
    pub average_ms: Option<f64>,
}

#[derive(Serialize, TS)]
pub struct UsageDay {
    pub day: String,
    pub exchanges: i32,
}

#[derive(Serialize, TS)]
pub struct Usage {
    pub groups: Vec<UsageGroup>,
    /// UTC days with at least one exchange, newest first.
    pub days: Vec<UsageDay>,
}

// ------------------------------------------------------------ desk, persona

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum DeskId {
    #[default]
    Abbey,
    Aviva,
    Abi,
    Quesar,
    Wdbx,
}

impl DeskId {
    pub fn name(self) -> &'static str {
        match self {
            Self::Abbey => "abbey",
            Self::Aviva => "aviva",
            Self::Abi => "abi",
            Self::Quesar => "quesar",
            Self::Wdbx => "wdbx",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum PersonaId {
    Abbey,
    Aviva,
    #[default]
    Abi,
}

impl PersonaId {
    pub fn name(self) -> &'static str {
        match self {
            Self::Abbey => "abbey",
            Self::Aviva => "aviva",
            Self::Abi => "abi",
        }
    }
}

#[derive(Debug, Clone, Serialize, TS)]
pub struct CatalogHit {
    pub id: &'static str,
    pub title: &'static str,
    pub href: &'static str,
    pub excerpt: &'static str,
    pub score: f64,
}

#[derive(Deserialize, TS)]
pub struct AskPersonaInput {
    pub prompt: String,
    #[serde(default)]
    #[ts(optional, as = "Option<PersonaId>")]
    pub persona: PersonaId,
}

#[derive(Deserialize, TS)]
pub struct AskDeskInput {
    pub desk: DeskId,
    pub prompt: String,
}

#[derive(Debug, Serialize, TS)]
#[serde(untagged)]
pub enum DeskAnswer {
    Model {
        #[serde(flatten)]
        reply: ChatReply,
        #[ts(type = "\"model\"")]
        mode: &'static str,
        desk: DeskId,
        hits: Vec<CatalogHit>,
    },
    Local {
        ok: True,
        #[ts(type = "\"local\"")]
        mode: &'static str,
        desk: DeskId,
        text: String,
        hits: Vec<CatalogHit>,
    },
}

// ------------------------------------------------------------------- admin

#[derive(Debug, Serialize, TS)]
#[serde(untagged)]
pub enum AdminStatus {
    Admin {
        #[ts(type = "true")]
        admin: bool,
    },
    Refused {
        #[ts(type = "false")]
        admin: bool,
        #[ts(type = "\"no_allowlist\" | \"not_admin\"")]
        reason: &'static str,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum AdminReason {
    Forbidden,
    Invalid,
}

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AdminAuditsInput {
    pub reason: String,
    #[ts(optional)]
    pub user_id: Option<String>,
}

#[derive(Serialize, TS)]
pub struct AdminAudits {
    pub ok: True,
    pub audits: Vec<AuditSummary>,
}

#[derive(Deserialize, TS)]
pub struct ReasonedInput {
    pub id: String,
    pub reason: String,
}

/// Event counts, kept in the order the query returned them.
#[derive(Debug, Default, TS)]
#[ts(type = "Record<string, number>")]
pub struct EventCounts(pub Vec<(String, i64)>);

impl Serialize for EventCounts {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut map = serializer.serialize_map(Some(self.0.len()))?;
        for (event, count) in &self.0 {
            map.serialize_entry(event, count)?;
        }
        map.end()
    }
}

#[derive(Debug, Serialize, TS)]
pub struct Conversion {
    #[ts(type = "number")]
    pub opens: i64,
    #[ts(type = "number")]
    pub successes: i64,
    pub rate: Option<f64>,
}

#[derive(Debug, Serialize, TS)]
pub struct TelemetrySummary {
    pub events: EventCounts,
    pub conversion: Conversion,
}

#[derive(Serialize, TS)]
pub struct AdminTelemetry {
    pub ok: True,
    pub summary: TelemetrySummary,
}

#[derive(Deserialize, TS)]
pub struct PageInput {
    pub page: u32,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct InquiryRow {
    #[ts(type = "number")]
    pub id: i64,
    pub user_id: Option<String>,
    pub name: String,
    pub email: String,
    pub company: String,
    pub project_type: String,
    pub message: String,
    pub created_at: String,
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AdminInquiries {
    pub ok: True,
    pub inquiries: Vec<InquiryRow>,
    pub page: u32,
    pub has_more: bool,
}

function!(GetConsoleStatus, "console.getConsoleStatus", NoInput => ConsoleStatus);
function!(AcceptConsent, "console.acceptConsent", AcceptConsentInput => Outcome<ConsentAccepted, ConsentReason>);
function!(WithdrawConsent, "console.withdrawConsent", NoInput => ChatConsent);
function!(SendChat, "console.sendChat", SendChatInput => ChatResult);
function!(GetMyUsage, "console.getMyUsage", NoInput => Usage);
function!(ListMyAudits, "console.listMyAudits", NoInput => Vec<AuditSummary>);
function!(ReadMyAudit, "console.readMyAudit", ReadAuditInput => ReadAuditResult);
function!(DeleteMyAudit, "console.deleteMyAudit", IdInput => DeleteAuditResult);
function!(GetAdminStatus, "console.getAdminStatus", NoInput => AdminStatus);
function!(ListAudits, "console.adminAudits", AdminAuditsInput => Outcome<AdminAudits, AdminReason>);
function!(AdminReadAudit, "console.adminReadAuditFn", ReasonedInput => ReadAuditResult);
function!(AdminDeleteAudit, "console.adminDeleteAuditFn", ReasonedInput => DeleteAuditResult);
function!(GetTelemetry, "console.adminTelemetry", NoInput => Outcome<AdminTelemetry, AdminReason>);
function!(ListInquiries, "console.adminInquiries", PageInput => Outcome<AdminInquiries, AdminReason>);
function!(AskPersona, "ai.askPersona", AskPersonaInput => ChatResult);
function!(AskDesk, "systems.askDesk", AskDeskInput => Outcome<DeskAnswer, ChatReason>);
