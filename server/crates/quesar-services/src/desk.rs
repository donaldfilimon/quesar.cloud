//! Lexical overlap search over the architecture catalog and the desk's
//! model-free reply (`src/lib/catalog-search.ts`).

use std::collections::HashSet;

use quesar_contract::console::{CatalogHit, DeskId};

use crate::catalog::Catalog;

const LIMIT: usize = 4;

fn tokens(value: &str) -> HashSet<String> {
    value
        .to_lowercase()
        .split(|c: char| !c.is_ascii_lowercase() && !c.is_ascii_digit())
        .filter(|word| word.len() > 2)
        .map(str::to_owned)
        .collect()
}

/// The share of the query's words that `text` contains.
fn overlap(wanted: &HashSet<String>, text: &str) -> f64 {
    if wanted.is_empty() {
        return 0.0;
    }
    let seen = tokens(text);
    wanted.iter().filter(|word| seen.contains(*word)).count() as f64 / wanted.len() as f64
}

/// The best matches first; equal scores keep the catalog's order.
pub fn catalog_hits(catalog: &'static Catalog, query: &str) -> Vec<CatalogHit> {
    let wanted = tokens(query);
    let mut hits: Vec<CatalogHit> = catalog
        .nodes()
        .iter()
        .map(|node| CatalogHit {
            id: &node.id,
            title: &node.title,
            href: &node.href,
            excerpt: &node.excerpt,
            score: overlap(&wanted, &node.search_text),
        })
        .collect();
    hits.sort_by(|a, b| b.score.total_cmp(&a.score));
    hits.truncate(LIMIT);
    hits
}

/// What the desk says when no model is configured. It names that limit.
pub fn local_reply(desk: DeskId, hits: &[CatalogHit]) -> String {
    let lines: Vec<String> = hits
        .iter()
        .filter(|hit| hit.score > 0.0)
        .take(2)
        .map(|hit| format!("{}: {}", hit.title, hit.excerpt))
        .collect();
    let body = if lines.is_empty() {
        "Nothing in the on-site catalog matched that wording.".to_owned()
    } else {
        lines.join(" ")
    };
    match desk {
        DeskId::Wdbx => {
            format!("Local retrieval. This is lexical overlap, not the Rust HNSW. {body}")
        }
        DeskId::Quesar => {
            format!("Local inspect. The model endpoint is not configured. {body}")
        }
        _ => format!(
            "Local {} desk. The model endpoint is not configured, so this stays on the catalog. {body}",
            desk.name()
        ),
    }
}
