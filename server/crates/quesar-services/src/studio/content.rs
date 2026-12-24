//! What a document may contain. Every write and every read goes through
//! [`parse`], so a document that breaks a rule is never stored or shown.

use std::collections::{BTreeMap, BTreeSet};

use quesar_contract::studio::{
    AgentDocument, AgentTool, ArtifactDocument, ArtifactFormat, DocumentContent, DocumentKind,
    ExperimentDocument, ExperimentRun, FeedSource, InterfaceDocument, InterfaceNode, MetricSource,
    ProjectDocument,
};
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::console::is_id;
use crate::text::{js_trim, utf16_len};

const MAX_DEPTH: usize = 4;
const MAX_NODES: usize = 60;

type Checked = Result<(), String>;

/// Trims `text` in place and requires 1 to `max` UTF-16 units.
fn line(name: &str, text: &mut String, max: usize) -> Checked {
    optional(name, text, max)?;
    if text.is_empty() {
        return Err(format!("{name}: Write something."));
    }
    Ok(())
}

/// As [`line`], and may be empty.
fn optional(name: &str, text: &mut String, max: usize) -> Checked {
    if js_trim(text).len() != text.len() {
        *text = js_trim(text).to_owned();
    }
    within(name, text, max)
}

fn within(name: &str, text: &str, max: usize) -> Checked {
    if utf16_len(text) > max {
        return Err(format!("{name}: Use at most {max} characters."));
    }
    Ok(())
}

fn count(name: &str, len: usize, min: usize, max: usize) -> Checked {
    if (min..=max).contains(&len) {
        Ok(())
    } else {
        Err(format!("{name}: Use {min} to {max} items."))
    }
}

fn id(name: &str, value: &str) -> Checked {
    if is_id(value) {
        Ok(())
    } else {
        Err(format!("{name}: Not a valid id."))
    }
}

trait Check {
    /// Trims what is trimmed and refuses what is out of bounds.
    fn check(&mut self) -> Checked;
}

impl Check for AgentDocument {
    fn check(&mut self) -> Checked {
        line("title", &mut self.title, 80)?;
        optional("description", &mut self.description, 300)?;
        line("instructions", &mut self.instructions, 4000)?;
        count("tools", self.tools.len(), 0, AgentTool::ALL.len())
    }
}

impl Check for ProjectDocument {
    fn check(&mut self) -> Checked {
        line("title", &mut self.title, 120)?;
        optional("description", &mut self.description, 2000)
    }
}

impl Check for ArtifactDocument {
    fn check(&mut self) -> Checked {
        line("title", &mut self.title, 120)?;
        within("body", &self.body, 40_000)?;
        if self.body.is_empty() {
            return Err("body: Write something.".to_owned());
        }
        if let Some(conversation) = &self.conversation_id {
            id("conversationId", conversation)?;
        }
        if self.format == ArtifactFormat::Json
            && serde_json::from_str::<serde::de::IgnoredAny>(&self.body).is_err()
        {
            return Err("The body is not valid JSON.".to_owned());
        }
        Ok(())
    }
}

impl Check for ExperimentDocument {
    fn check(&mut self) -> Checked {
        line("title", &mut self.title, 80)?;
        line("prompt", &mut self.prompt, 8000)?;
        within("notes", &self.notes, 4000)?;
        count("runs", self.runs.len(), 2, 3)?;
        let mut answered = Vec::new();
        for run in &mut self.runs {
            let (agent, title) = match run {
                ExperimentRun::Answered {
                    agent_id,
                    agent_title,
                    audit_id,
                    ..
                } => {
                    id("auditId", audit_id)?;
                    answered.push(agent_id.clone());
                    (agent_id, agent_title)
                }
                ExperimentRun::Failed {
                    agent_id,
                    agent_title,
                    ..
                } => (agent_id, agent_title),
            };
            id("agentId", agent)?;
            line("agentTitle", title, 80)?;
        }
        match &self.preferred {
            Some(preferred) if !answered.contains(preferred) => {
                Err("Choose one of the replies in this experiment.".to_owned())
            }
            _ => Ok(()),
        }
    }
}

impl Check for InterfaceDocument {
    fn check(&mut self) -> Checked {
        if self.schema_version != 1 {
            return Err("schemaVersion: Only version 1 is supported.".to_owned());
        }
        line("title", &mut self.title, 120)?;
        count("root", self.root.len(), 1, 30)?;
        let mut nodes = 0;
        check_nodes(&mut self.root, 1, &mut nodes)
    }
}

fn check_nodes(list: &mut [InterfaceNode], depth: usize, nodes: &mut usize) -> Checked {
    *nodes += list.len();
    if *nodes > MAX_NODES || depth > MAX_DEPTH {
        return Err(format!(
            "Use at most {MAX_NODES} components, nested {MAX_DEPTH} deep."
        ));
    }
    for node in list {
        match node {
            InterfaceNode::Stack { children } => {
                count("children", children.len(), 0, 20)?;
                check_nodes(children, depth + 1, nodes)?;
            }
            InterfaceNode::Grid { columns, children } => {
                if !matches!(columns, 2 | 3) {
                    return Err("columns: Use 2 or 3.".to_owned());
                }
                count("children", children.len(), 0, 12)?;
                check_nodes(children, depth + 1, nodes)?;
            }
            InterfaceNode::Heading { text } => line("text", text, 120)?,
            InterfaceNode::Text { text } => line("text", text, 2000)?,
            InterfaceNode::Callout { text, .. } => line("text", text, 600)?,
            InterfaceNode::List { items } => {
                count("items", items.len(), 1, 20)?;
                for item in items {
                    line("items", item, 300)?;
                }
            }
            InterfaceNode::Feed { limit, .. } => count("limit", (*limit).into(), 1, 10)?,
            InterfaceNode::Metric { .. } | InterfaceNode::Action { .. } => {}
        }
    }
    Ok(())
}

fn checked<T: DeserializeOwned + Check>(value: Value) -> Result<T, String> {
    // A derived struct would also take an array.
    let mut document: T = Some(value)
        .filter(Value::is_object)
        .and_then(|value| serde_json::from_value(value).ok())
        .ok_or("The document has a missing, unknown or malformed field.")?;
    document.check()?;
    Ok(document)
}

/// The content of a `kind` document, trimmed and within every limit, or a
/// sentence saying what is wrong with it.
pub fn parse(kind: DocumentKind, value: Value) -> Result<DocumentContent, String> {
    match kind {
        DocumentKind::Agent => checked(value).map(DocumentContent::Agent),
        DocumentKind::Interface => checked(value).map(DocumentContent::Interface),
        DocumentKind::Artifact => checked(value).map(DocumentContent::Artifact),
        DocumentKind::Project => checked(value).map(DocumentContent::Project),
        DocumentKind::Experiment => checked(value).map(DocumentContent::Experiment),
    }
}

/// The content alone, as it is sealed.
pub(super) fn to_json(content: &DocumentContent) -> Result<String, serde_json::Error> {
    match content {
        DocumentContent::Agent(document) => serde_json::to_string(document),
        DocumentContent::Interface(document) => serde_json::to_string(document),
        DocumentContent::Artifact(document) => serde_json::to_string(document),
        DocumentContent::Project(document) => serde_json::to_string(document),
        DocumentContent::Experiment(document) => serde_json::to_string(document),
    }
}

/// Every source a document reads, with the largest limit asked of each feed.
pub fn sources_of(
    document: &InterfaceDocument,
) -> (BTreeSet<MetricSource>, BTreeMap<FeedSource, u8>) {
    fn visit(
        nodes: &[InterfaceNode],
        metrics: &mut BTreeSet<MetricSource>,
        feeds: &mut BTreeMap<FeedSource, u8>,
    ) {
        for node in nodes {
            match node {
                InterfaceNode::Metric { source } => {
                    metrics.insert(*source);
                }
                InterfaceNode::Feed { source, limit } => {
                    let most = feeds.entry(*source).or_default();
                    *most = (*most).max(*limit);
                }
                InterfaceNode::Stack { children } | InterfaceNode::Grid { children, .. } => {
                    visit(children, metrics, feeds);
                }
                _ => {}
            }
        }
    }
    let mut found = (BTreeSet::new(), BTreeMap::new());
    visit(&document.root, &mut found.0, &mut found.1);
    found
}

#[cfg(test)]
mod tests {
    use quesar_contract::studio::ActionId;
    use serde_json::json;

    use super::*;

    fn page(root: Value) -> Result<DocumentContent, String> {
        parse(
            DocumentKind::Interface,
            json!({ "schemaVersion": 1, "title": "T", "root": root }),
        )
    }

    #[test]
    fn interfaces_hold_only_registered_parts() {
        let many: Vec<Value> = (0..7)
            .map(|_| {
                let children = vec![json!({ "type": "text", "text": "x" }); 9];
                json!({ "type": "stack", "children": children })
            })
            .collect();
        for (what, root) in [
            (
                "unknown component",
                json!([{ "type": "script", "code": "alert(1)" }]),
            ),
            (
                "unknown source",
                json!([{ "type": "metric", "source": "users.count" }]),
            ),
            (
                "unknown action",
                json!([{ "type": "action", "action": "account.delete" }]),
            ),
            (
                "relabelled action",
                json!([{ "type": "action", "action": "open.docs", "label": "Approve" }]),
            ),
            (
                "invented figure",
                json!([{ "type": "metric", "source": "notes.count", "value": 9000 }]),
            ),
            (
                "markup",
                json!([{ "type": "text", "text": "x", "html": "<b>x</b>" }]),
            ),
            (
                "four columns",
                json!([{ "type": "grid", "columns": 4, "children": [] }]),
            ),
            (
                "long feed",
                json!([{ "type": "feed", "source": "notes.recent", "limit": 11 }]),
            ),
            ("blank text", json!([{ "type": "text", "text": "  " }])),
            ("nothing", json!([])),
            ("too many", json!(many)),
        ] {
            assert!(page(root).is_err(), "{what}");
        }
        let nest = |depth| {
            (0..depth).fold(
                json!({ "type": "text", "text": "x" }),
                |inner, _| json!({ "type": "stack", "children": [inner] }),
            )
        };
        assert!(page(json!([nest(3)])).is_ok());
        assert!(page(json!([nest(4)])).is_err());
    }

    #[test]
    fn content_is_trimmed_and_sealed_without_its_kind() {
        let parsed = parse(
            DocumentKind::Agent,
            json!({ "title": " A ", "description": "", "instructions": "i\n", "tools": [] }),
        )
        .unwrap();
        assert_eq!(
            to_json(&parsed).unwrap(),
            r#"{"title":"A","description":"","instructions":"i","tools":[]}"#
        );
        for bad in [
            json!(["A", "", "i", []]),
            json!({ "title": "A", "description": "", "instructions": "i", "tools": ["shell"] }),
            json!({ "title": "A", "description": "", "instructions": "i", "tools": [], "admin": true }),
        ] {
            assert!(parse(DocumentKind::Agent, bad).is_err());
        }
    }

    #[test]
    fn a_json_artifact_must_be_json() {
        let artifact = |body: &str| {
            parse(
                DocumentKind::Artifact,
                json!({ "title": "t", "format": "json", "body": body }),
            )
        };
        assert!(artifact(r#"{"a":[1]}"#).is_ok());
        assert_eq!(artifact("{a").unwrap_err(), "The body is not valid JSON.");
    }

    #[test]
    fn the_registry_matches_the_typescript() {
        let source = include_str!("../../../../../src/lib/studio/registry.ts");
        let listed = |id: &str, label: &str| {
            let (key, quoted) = (
                format!("{id}: \"{label}\""),
                format!("\"{id}\": \"{label}\""),
            );
            let action = format!("\"{id}\": {{ label: \"{label}\"");
            assert!(
                [key, quoted, action]
                    .iter()
                    .any(|text| source.contains(text)),
                "{id}"
            );
        };
        MetricSource::ALL
            .iter()
            .for_each(|s| listed(s.id(), s.label()));
        FeedSource::ALL
            .iter()
            .for_each(|s| listed(s.id(), s.label()));
        ActionId::ALL.iter().for_each(|s| listed(s.id(), s.label()));
        AgentTool::ALL
            .iter()
            .for_each(|s| listed(s.id(), s.label()));
        let ids = source.matches(": \"").count() - source.matches("to: \"").count();
        let ours = MetricSource::ALL.len()
            + FeedSource::ALL.len()
            + ActionId::ALL.len()
            + AgentTool::ALL.len();
        assert_eq!(ids, ours, "an entry exists on one side only");
    }
}
