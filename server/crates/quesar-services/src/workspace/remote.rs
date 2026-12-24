//! File listings from Google Drive and Microsoft Graph. Only mapped rows leave
//! this module; a row that cannot be shown (no id, no link, a folder) is
//! dropped.

use quesar_auth::oauth::http;
use quesar_contract::connections::{
    WorkspaceFile, WorkspaceFileKind, WorkspaceProvider, WorkspaceSource,
};
use serde_json::Value;
use time::format_description::well_known::Rfc3339;
use time::{Duration, OffsetDateTime};
use url::Url;

use super::{Secret, WorkspaceError, WorkspaceService};
use crate::console::iso;
use crate::text::{is_js_whitespace, js_trim};

const PAGE_SIZE: &str = "100";
/// 100 Graph items with their wrappers do not fit the usual cap.
const LISTING_CAP: usize = 2 * 1024 * 1024;
const DEFAULT_DAYS: i64 = 30;
const MAX_DAYS: i64 = 365;
const DRIVE_FIELDS: &str =
    "files(id,name,mimeType,modifiedTime,size,webViewLink,owners(displayName,emailAddress))";

/// The `days` parameter as JavaScript's `parseInt` reads it, within 1 to 365.
pub fn requested_days(raw: Option<&str>) -> i64 {
    let text = raw.unwrap_or_default().trim_start_matches(is_js_whitespace);
    let digits = text.strip_prefix('+').unwrap_or(text);
    let end = digits
        .find(|c: char| !c.is_ascii_digit())
        .unwrap_or(digits.len());
    match &digits[..end] {
        "" => DEFAULT_DAYS,
        // All digits: only a number too large can fail to parse.
        digits => match digits.parse().unwrap_or(MAX_DAYS) {
            0 => DEFAULT_DAYS,
            days => days.min(MAX_DAYS),
        },
    }
}

fn text(value: &Value) -> Option<String> {
    value
        .as_str()
        .filter(|text| !js_trim(text).is_empty())
        .map(str::to_owned)
}

/// A size is a number or a string of digits, depending on the endpoint.
fn bytes(value: &Value) -> Option<u64> {
    value.as_u64().or_else(|| {
        let text = value.as_str()?;
        text.bytes()
            .all(|b| b.is_ascii_digit())
            .then(|| text.parse().ok())?
    })
}

fn date(value: &Value) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(value.as_str()?, &Rfc3339).ok()
}

fn kind(mime: Option<String>) -> WorkspaceFileKind {
    let mime = mime.unwrap_or_default().to_lowercase();
    let has = |parts: [&str; 2]| parts.iter().any(|part| mime.contains(part));
    if mime == "application/pdf" {
        WorkspaceFileKind::Pdf
    } else if has(["presentation", "powerpoint"]) {
        WorkspaceFileKind::Slides
    } else if has(["spreadsheet", "excel"]) {
        WorkspaceFileKind::Sheet
    } else if has(["document", "msword"]) || mime.starts_with("text/") {
        WorkspaceFileKind::Doc
    } else {
        WorkspaceFileKind::Other
    }
}

fn drive_file(row: &Value) -> Option<WorkspaceFile> {
    let mime = text(&row["mimeType"]);
    if mime.as_deref() == Some("application/vnd.google-apps.folder") {
        return None;
    }
    let owner = &row["owners"][0];
    Some(WorkspaceFile {
        id: format!("google-drive:{}", text(&row["id"])?),
        title: text(&row["name"])?,
        kind: kind(mime),
        source: WorkspaceSource::GoogleDrive,
        modified: iso(date(&row["modifiedTime"])?),
        size_bytes: bytes(&row["size"]),
        url: text(&row["webViewLink"])?,
        owner: text(&owner["displayName"]).or_else(|| text(&owner["emailAddress"])),
    })
}

/// A Graph row changed at or after `since`. The endpoint has no date filter.
fn graph_item(row: &Value, since: OffsetDateTime) -> Option<WorkspaceFile> {
    // A shared item is a wrapper; the real metadata is inside it.
    let item = Some(&row["remoteItem"])
        .filter(|remote| remote.is_object())
        .unwrap_or(row);
    if item["folder"].is_object() {
        return None;
    }
    let either = |name: &str| text(&item[name]).or_else(|| text(&row[name]));
    let first = |name: &'static str| {
        Some(&item[name])
            .filter(|v| !v.is_null())
            .unwrap_or(&row[name])
    };
    let modified = date(first("lastModifiedDateTime")).filter(|at| *at >= since)?;
    Some(WorkspaceFile {
        id: format!("sharepoint:{}", either("id")?),
        title: either("name")?,
        kind: kind(text(&item["file"]["mimeType"])),
        source: WorkspaceSource::Sharepoint,
        modified: iso(modified),
        size_bytes: bytes(first("size")),
        url: either("webUrl")?,
        owner: text(&item["lastModifiedBy"]["user"]["displayName"]),
    })
}

fn rows<T>(list: &Value, map: impl Fn(&Value) -> Option<T>) -> Vec<T> {
    list.as_array()
        .into_iter()
        .flatten()
        .filter_map(map)
        .collect()
}

impl WorkspaceService {
    async fn get(&self, url: &str, token: &Secret) -> Result<Value, http::HttpError> {
        let bearer = zeroize::Zeroizing::new(format!("Bearer {}", token.expose()));
        let allow_http = self.config.allow_http;
        http::get_json_capped(&self.http, url, Some(&bearer), allow_http, LISTING_CAP).await
    }

    /// The files changed in the last `days` days, one page at most.
    pub(super) async fn files(
        &self,
        provider: WorkspaceProvider,
        token: &Secret,
        days: i64,
    ) -> Result<Vec<WorkspaceFile>, WorkspaceError> {
        let failed = |error| WorkspaceError::Provider(provider, error);
        let since = self.now() - Duration::days(days);
        let endpoint = match provider {
            WorkspaceProvider::Google => &self.config.endpoints.google_files,
            WorkspaceProvider::Microsoft => &self.config.endpoints.microsoft_files,
        };
        let mut url = Url::parse(endpoint).map_err(|_| failed(http::HttpError::InvalidUrl))?;
        Ok(match provider {
            WorkspaceProvider::Google => {
                let query = format!("trashed = false and modifiedTime > '{}'", iso(since));
                url.query_pairs_mut()
                    .append_pair("q", &query)
                    .append_pair("fields", DRIVE_FIELDS)
                    .append_pair("orderBy", "modifiedTime desc")
                    .append_pair("pageSize", PAGE_SIZE)
                    .append_pair("spaces", "drive");
                let body = self.get(url.as_str(), token).await.map_err(failed)?;
                rows(&body["files"], drive_file)
            }
            WorkspaceProvider::Microsoft => {
                url.query_pairs_mut().append_pair("$top", PAGE_SIZE);
                let body = self.get(url.as_str(), token).await.map_err(failed)?;
                rows(&body["value"], |row| graph_item(row, since))
            }
        })
    }

    /// The connected account's address, so the user can see which one it is.
    /// Best effort: a failure is an unknown account, not a failed connection.
    pub(super) async fn account_email(
        &self,
        provider: WorkspaceProvider,
        token: &Secret,
    ) -> Option<String> {
        let endpoint = match provider {
            WorkspaceProvider::Google => &self.config.endpoints.google_identity,
            WorkspaceProvider::Microsoft => &self.config.endpoints.microsoft_identity,
        };
        let body = self.get(endpoint, token).await.ok()?;
        ["email", "mail", "userPrincipalName"]
            .into_iter()
            .find_map(|name| text(&body[name]))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use time::macros::datetime;

    use super::*;

    #[test]
    fn days_read_as_parse_int_does_and_are_clamped() {
        for (raw, days) in [
            (None, 30),
            (Some(""), 30),
            (Some("7"), 7),
            (Some(" 12"), 12),
            (Some("+5"), 5),
            (Some("30abc"), 30),
            (Some("0"), 30),
            (Some("-3"), 30),
            (Some("1e3"), 1),
            (Some("9999"), 365),
            (Some("1234567890123456789012345"), 365),
        ] {
            assert_eq!(requested_days(raw), days, "{raw:?}");
        }
    }

    #[test]
    fn a_drive_row_is_mapped_or_dropped() {
        let row = json!({
            "id": "1", "name": "Plan", "mimeType": "application/vnd.google-apps.document",
            "modifiedTime": "2026-12-01T10:00:00.5Z", "size": "42", "webViewLink": "https://d/1",
            "owners": [{ "displayName": " ", "emailAddress": "o@example.com" }], "secret": "x",
        });
        let file = serde_json::to_value(drive_file(&row).unwrap()).unwrap();
        assert_eq!(
            file,
            json!({
                "id": "google-drive:1", "title": "Plan", "kind": "doc", "source": "google-drive",
                "modified": "2026-12-01T10:00:00.500Z", "sizeBytes": 42, "url": "https://d/1",
                "owner": "o@example.com",
            })
        );
        for (name, value) in [
            ("id", json!(null)),
            ("name", json!("  ")),
            ("webViewLink", json!(7)),
            ("modifiedTime", json!("yesterday")),
            ("mimeType", json!("application/vnd.google-apps.folder")),
        ] {
            let mut bad = row.clone();
            bad[name] = value;
            assert_eq!(drive_file(&bad), None, "{name}");
        }
    }

    #[test]
    fn a_graph_row_reads_through_its_wrapper_and_the_window() {
        let since = datetime!(2026-12-01 0:00 UTC);
        let row = json!({
            "id": "outer", "name": "Outer", "webUrl": "https://s/outer",
            "remoteItem": {
                "id": "inner", "file": { "mimeType": "application/vnd.ms-excel" }, "size": 9,
                "lastModifiedDateTime": "2026-12-01T00:00:00Z",
                "lastModifiedBy": { "user": { "displayName": "Ada" } },
            },
        });
        let file = graph_item(&row, since).unwrap();
        assert_eq!(
            (file.id.as_str(), file.title.as_str()),
            ("sharepoint:inner", "Outer")
        );
        assert_eq!(
            (file.kind, file.size_bytes),
            (WorkspaceFileKind::Sheet, Some(9))
        );
        assert_eq!(file.owner.as_deref(), Some("Ada"));
        assert!(graph_item(&row, since + Duration::seconds(1)).is_none());
        let mut folder = row;
        folder["remoteItem"]["folder"] = json!({});
        assert!(graph_item(&folder, since).is_none());
    }
}
