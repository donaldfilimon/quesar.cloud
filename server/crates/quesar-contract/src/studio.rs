//! The signed-in user's studio: agents, generated interfaces, artifacts,
//! projects and lab experiments, plus read-only API keys.
//!
//! A generated interface is data, never code. The component types, data
//! sources and actions below are the only ones a document can name, and an
//! unknown key is refused, so a document cannot relabel an action or state a
//! figure. `src/lib/studio/{schemas,registry}.ts` hold the same rules.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::console::{ChatReason, IdInput};
use crate::{Done, False, NoInput, Outcome, True, function};

/// An enum whose values are registered names with a label.
macro_rules! registry {
    ($(#[$meta:meta])* $name:ident { $($variant:ident = $id:literal, $label:literal;)+ }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
        pub enum $name {
            $(#[serde(rename = $id)] $variant,)+
        }

        impl $name {
            pub const ALL: &'static [Self] = &[$(Self::$variant),+];

            pub fn id(self) -> &'static str {
                match self { $(Self::$variant => $id),+ }
            }

            pub fn label(self) -> &'static str {
                match self { $(Self::$variant => $label),+ }
            }
        }
    };
}

registry! {
    /// A figure an interface may show.
    MetricSource {
        Conversations = "conversations.count", "Saved conversations";
        Exchanges = "exchanges.count", "Audited exchanges";
        Artifacts = "artifacts.count", "Artifacts";
        Agents = "agents.count", "Agents";
        Notes = "notes.count", "Field notes";
    }
}

registry! {
    /// A list an interface may show.
    FeedSource {
        Conversations = "conversations.recent", "Recent conversations";
        Artifacts = "artifacts.recent", "Recent artifacts";
        Notes = "notes.recent", "Recent field notes";
    }
}

registry! {
    /// An action an interface may offer. Each only opens a page of this site.
    ActionId {
        Desk = "open.desk", "Open the desk";
        Console = "open.console", "Open the console";
        Studio = "open.studio", "Open the studio";
        Docs = "open.docs", "Read the docs";
        Research = "open.research", "Browse research";
        Architecture = "open.architecture", "Explore the architecture";
    }
}

registry! {
    /// A tool an agent's owner may grant it.
    AgentTool {
        SearchCatalog = "searchCatalog", "Search this site's public architecture catalog";
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum DocumentKind {
    Agent,
    Interface,
    Artifact,
    Project,
    Experiment,
}

impl DocumentKind {
    pub fn name(self) -> &'static str {
        match self {
            Self::Agent => "agent",
            Self::Interface => "interface",
            Self::Artifact => "artifact",
            Self::Project => "project",
            Self::Experiment => "experiment",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Tone {
    Info,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
pub enum InterfaceNode {
    Stack {
        children: Vec<InterfaceNode>,
    },
    Grid {
        #[ts(type = "2 | 3")]
        columns: u8,
        children: Vec<InterfaceNode>,
    },
    Heading {
        text: String,
    },
    Text {
        text: String,
    },
    Callout {
        tone: Tone,
        text: String,
    },
    List {
        items: Vec<String>,
    },
    Metric {
        source: MetricSource,
    },
    Feed {
        source: FeedSource,
        limit: u8,
    },
    Action {
        action: ActionId,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InterfaceDocument {
    #[ts(type = "1")]
    pub schema_version: u8,
    pub title: String,
    pub root: Vec<InterfaceNode>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct AgentDocument {
    pub title: String,
    pub description: String,
    pub instructions: String,
    /// Granted one by one by the owner; a new agent has none.
    pub tools: Vec<AgentTool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ArtifactFormat {
    Markdown,
    Text,
    Json,
    Csv,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ArtifactDocument {
    pub title: String,
    pub format: ArtifactFormat,
    pub body: String,
    /// The conversation it was saved from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub conversation_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ProjectDocument {
    pub title: String,
    pub description: String,
}

/// One agent's answer in an experiment, or why there is none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(untagged, rename_all_fields = "camelCase", deny_unknown_fields)]
pub enum ExperimentRun {
    Answered {
        agent_id: String,
        agent_title: String,
        /// Wall-clock time of the whole request, audit included.
        #[ts(type = "number")]
        elapsed_ms: u64,
        ok: True,
        reply: String,
        model: String,
        audit_id: String,
    },
    Failed {
        agent_id: String,
        agent_title: String,
        #[ts(type = "number")]
        elapsed_ms: u64,
        ok: False,
        message: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExperimentDocument {
    pub title: String,
    pub prompt: String,
    pub ran_at: String,
    pub runs: Vec<ExperimentRun>,
    /// The agent whose reply the owner preferred.
    pub preferred: Option<String>,
    pub notes: String,
}

/// A document's content under its kind.
#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(tag = "kind", content = "content", rename_all = "lowercase")]
pub enum DocumentContent {
    Agent(AgentDocument),
    Interface(InterfaceDocument),
    Artifact(ArtifactDocument),
    Project(ProjectDocument),
    Experiment(ExperimentDocument),
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DocumentSummary {
    pub id: String,
    pub kind: DocumentKind,
    /// Null when it cannot be decrypted with the current keys.
    pub title: Option<String>,
    pub project_id: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct StudioDocument {
    pub id: String,
    pub project_id: Option<String>,
    /// The version in use, and the lock a save must name.
    pub head: i32,
    pub can_undo: bool,
    pub can_redo: bool,
    pub updated_at: String,
    #[serde(flatten)]
    pub body: DocumentContent,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum StudioReason {
    Invalid,
    NotFound,
    Conflict,
    Limit,
    EncryptionNotConfigured,
    Unreadable,
}

#[derive(Debug, Serialize, TS)]
pub struct StudioList {
    pub ok: True,
    pub documents: Vec<DocumentSummary>,
}

#[derive(Debug, Serialize, TS)]
pub struct StudioOpened {
    pub ok: True,
    pub document: StudioDocument,
}

pub type StudioResult = Outcome<StudioOpened, StudioReason>;

#[derive(Deserialize, TS)]
pub struct ReadStudioInput {
    pub kind: DocumentKind,
    pub id: String,
}

/// Omit `id` and `head` to create.
#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct SaveStudioInput {
    /// Never `experiment`: only the server that ran one writes it.
    pub kind: DocumentKind,
    #[ts(optional)]
    pub id: Option<String>,
    #[ts(optional)]
    pub head: Option<i32>,
    #[ts(optional = nullable)]
    pub project_id: Option<String>,
    #[ts(type = "unknown")]
    pub content: Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Step {
    Undo,
    Redo,
}

#[derive(Deserialize, TS)]
pub struct StepStudioInput {
    pub kind: DocumentKind,
    pub id: String,
    pub head: i32,
    pub direction: Step,
}

// -------------------------------------------------------------- interfaces

#[derive(Deserialize, TS)]
pub struct DraftInterfaceInput {
    pub request: String,
    /// The document to change; omit for a new one.
    #[serde(default)]
    #[ts(optional, type = "unknown")]
    pub current: Option<Value>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum DraftFailure {
    InvalidDraft,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(untagged)]
pub enum DraftReason {
    Chat(ChatReason),
    Draft(DraftFailure),
}

#[derive(Debug, Serialize, TS)]
pub struct InterfaceDraft {
    pub ok: True,
    pub document: InterfaceDocument,
    pub provider: &'static str,
    pub model: &'static str,
}

#[derive(Debug, Serialize, TS)]
pub struct FeedItem {
    pub id: String,
    pub label: String,
    pub at: String,
}

/// Only the sources the saved document names.
#[derive(Debug, Default, Serialize, TS)]
pub struct InterfaceData {
    pub metrics: BTreeMap<MetricSource, i32>,
    pub feeds: BTreeMap<FeedSource, Vec<FeedItem>>,
}

#[derive(Debug, Serialize, TS)]
pub struct InterfaceDataRead {
    pub ok: True,
    pub data: InterfaceData,
}

// --------------------------------------------------------------------- lab

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RunLabInput {
    pub prompt: String,
    /// Two or three of the owner's agents.
    pub agent_ids: Vec<String>,
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(untagged)]
pub enum LabReason {
    Studio(StudioReason),
    Chat(ChatReason),
}

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RateLabInput {
    pub id: String,
    pub head: i32,
    pub preferred: Option<String>,
    pub notes: String,
    pub project_id: Option<String>,
}

// ---------------------------------------------------------------- API keys

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeySummary {
    pub id: String,
    pub name: String,
    /// The key's last four characters.
    pub hint: String,
    pub created_at: String,
    pub expires_at: String,
    pub last_used_at: Option<String>,
}

#[derive(Deserialize, TS)]
pub struct CreateApiKeyInput {
    pub name: String,
    #[ts(type = "30 | 90 | 365")]
    pub days: u16,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum KeyReason {
    Limit,
}

/// `key` is the only copy; it cannot be shown again. Not `Debug`.
#[derive(Serialize, TS)]
pub struct ApiKeyCreated {
    pub ok: True,
    pub key: String,
}

#[derive(Debug, Serialize, TS)]
pub struct Revoked {
    /// Whether a key was found and revoked.
    pub ok: bool,
}

function!(ListStudio, "studio.listStudio", NoInput => Outcome<StudioList, StudioReason>);
function!(ReadStudio, "studio.readStudio", ReadStudioInput => StudioResult);
function!(SaveStudio, "studio.saveStudio", SaveStudioInput => StudioResult);
function!(StepStudio, "studio.stepStudio", StepStudioInput => StudioResult);
function!(DeleteStudio, "studio.deleteStudio", IdInput => Outcome<Done, StudioReason>);
function!(DraftInterface, "studio.draftInterface", DraftInterfaceInput => Outcome<InterfaceDraft, DraftReason>);
function!(ReadInterfaceData, "studio.readInterfaceData", IdInput => Outcome<InterfaceDataRead, StudioReason>);
function!(RunLab, "studio.runLab", RunLabInput => Outcome<StudioOpened, LabReason>);
function!(RateLab, "studio.rateLab", RateLabInput => StudioResult);
function!(ListApiKeys, "studio.listApiKeys", NoInput => Vec<ApiKeySummary>);
function!(CreateApiKey, "studio.createApiKey", CreateApiKeyInput => Outcome<ApiKeyCreated, KeyReason>);
function!(RevokeApiKey, "studio.revokeApiKey", IdInput => Revoked);
