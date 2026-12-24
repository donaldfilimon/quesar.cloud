//! What `/api/workspace/*` answers: Google Drive and SharePoint connections
//! and their file listings. These are plain routes, not server functions,
//! because Connect and its callback are navigations.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::True;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum WorkspaceProvider {
    Google,
    Microsoft,
}

/// Why a provider cannot be used right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum ConnectionReason {
    ProviderNotConfigured,
    EncryptionNotConfigured,
    /// This user has not linked an account.
    NotConnected,
    /// A stored token no longer opens, so the user must connect again.
    ReauthRequired,
}

impl ConnectionReason {
    pub fn code(self) -> &'static str {
        match self {
            Self::ProviderNotConfigured => "provider_not_configured",
            Self::EncryptionNotConfigured => "encryption_not_configured",
            Self::NotConnected => "not_connected",
            Self::ReauthRequired => "reauth_required",
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceConnection {
    pub provider: WorkspaceProvider,
    pub label: &'static str,
    /// Connect can run: OAuth client configured and the encryption key valid.
    pub configured: bool,
    pub reason: Option<ConnectionReason>,
    /// This user has a usable linked account.
    pub connected: bool,
    /// A stored row exists (usable or not); Disconnect can delete it.
    pub stored: bool,
    pub account_email: Option<String>,
    pub scope: Option<String>,
    pub connected_at: Option<String>,
}

#[derive(Debug, Serialize, TS)]
pub struct WorkspaceConnections {
    pub ok: True,
    pub providers: Vec<WorkspaceConnection>,
}

#[derive(Debug, Serialize, TS)]
pub struct WorkspaceDisconnected {
    pub ok: True,
    /// Whether there was a stored connection to delete.
    pub removed: bool,
    /// Whether the provider confirmed that the grant itself is revoked.
    pub revoked: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum WorkspaceFileKind {
    Doc,
    Slides,
    Sheet,
    Pdf,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum WorkspaceSource {
    GoogleDrive,
    Sharepoint,
}

#[derive(Debug, Clone, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFile {
    pub id: String,
    pub title: String,
    pub kind: WorkspaceFileKind,
    pub source: WorkspaceSource,
    pub modified: String,
    /// Null when the source reports no size.
    #[ts(type = "number | null")]
    pub size_bytes: Option<u64>,
    pub url: String,
    pub owner: Option<String>,
}

#[derive(Debug, Serialize, TS)]
pub struct WorkspaceFiles {
    pub ok: True,
    pub connected: bool,
    /// Set when `connected` is false.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub reason: Option<ConnectionReason>,
    pub files: Vec<WorkspaceFile>,
}
