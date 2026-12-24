//! The signed-in user's conversation history, rebuilt from their audits.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::console::{ChatRole, IdInput};
use crate::{Done, Outcome, True, function};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ChatSurface {
    Desk,
    #[default]
    Console,
    Persona,
    Agent,
}

impl ChatSurface {
    pub fn name(self) -> &'static str {
        match self {
            Self::Desk => "desk",
            Self::Console => "console",
            Self::Persona => "persona",
            Self::Agent => "agent",
        }
    }
}

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ConversationSummary {
    pub id: String,
    #[ts(as = "ChatSurface")]
    pub surface: String,
    /// The desk, persona or agent id; null for the console.
    pub variant: Option<String>,
    /// From the first question. Null when it cannot be decrypted.
    pub title: Option<String>,
    pub exchanges: i32,
    pub updated_at: String,
    pub project_id: Option<String>,
}

#[derive(Serialize, TS)]
pub struct ConversationMessage {
    pub id: String,
    pub role: ChatRole,
    pub text: String,
}

#[derive(Serialize, TS)]
pub struct ConversationRecord {
    pub id: String,
    #[ts(as = "ChatSurface")]
    pub surface: String,
    pub variant: Option<String>,
    pub messages: Vec<ConversationMessage>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ConversationReason {
    Invalid,
    NotFound,
    EncryptionNotConfigured,
    Undecryptable,
}

#[derive(Serialize, TS)]
pub struct Conversations {
    pub ok: True,
    pub conversations: Vec<ConversationSummary>,
}

#[derive(Serialize, TS)]
pub struct ConversationMatches {
    pub ok: True,
    pub conversations: Vec<ConversationSummary>,
    /// False when older audits were left out of the search.
    pub complete: bool,
}

#[derive(Serialize, TS)]
pub struct ConversationOpened {
    pub ok: True,
    pub conversation: ConversationRecord,
}

#[derive(Serialize, TS)]
pub struct ConversationDeleted {
    pub ok: True,
    #[ts(type = "number")]
    pub deleted: u64,
}

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ListConversationsInput {
    #[ts(optional)]
    pub surface: Option<ChatSurface>,
    #[ts(optional)]
    pub project_id: Option<String>,
}

#[derive(Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FileConversationInput {
    pub id: String,
    pub project_id: Option<String>,
}

#[derive(Deserialize, TS)]
pub struct SearchConversationsInput {
    pub surface: ChatSurface,
    pub query: String,
}

function!(ListConversations, "conversations.listMyConversations", ListConversationsInput => Outcome<Conversations, ConversationReason>);
function!(ReadConversation, "conversations.readMyConversation", IdInput => Outcome<ConversationOpened, ConversationReason>);
function!(FileConversation, "conversations.fileMyConversation", FileConversationInput => Outcome<Done, ConversationReason>);
function!(DeleteConversation, "conversations.deleteMyConversation", IdInput => Outcome<ConversationDeleted, ConversationReason>);
function!(SearchConversations, "conversations.searchMyConversations", SearchConversationsInput => Outcome<ConversationMatches, ConversationReason>);
