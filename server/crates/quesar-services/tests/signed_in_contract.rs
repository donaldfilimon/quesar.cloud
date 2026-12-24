use quesar_contract::console::{DeskId, PersonaId};
use quesar_services::catalog::Catalog;
use quesar_services::console::{
    AGENT_PROMPT, MAX_CHAT_BYTES, MAX_MESSAGE_CHARS, MAX_TURNS, POLICY_VERSION, RETENTION_DAYS,
    SYSTEM_PREAMBLE, desk_prompt, persona_prompt, summarize,
};
use quesar_services::crypto::{SealingKeys, digest};
use quesar_services::desk::{catalog_hits, local_reply};
use serde_json::{Value, json};

#[test]
fn signed_in_audit_matches_the_typescript_seal_and_digest() {
    let vectors: Value =
        serde_json::from_str(include_str!("../../../contract/signed-in-vectors.json")).unwrap();
    let audit = &vectors["audit"];
    let field = |name| audit[name].as_str().unwrap();
    let keys = SealingKeys::new(Some(field("key")), None);
    assert_eq!(
        keys.open(field("sealed"), field("aad")).unwrap(),
        field("plaintext"),
    );
    assert_eq!(digest(field("plaintext")), field("digest"));
}

#[test]
fn digest_uses_unpadded_base64url_sha256() {
    assert_eq!(digest(""), "47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU");
    assert_eq!(digest("abc"), "ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
}

fn vectors() -> Value {
    serde_json::from_str(include_str!("../../../contract/signed-in-vectors.json")).unwrap()
}

#[test]
fn the_desk_without_a_model_answers_as_the_typescript_does() {
    let catalog = Catalog::embedded().unwrap();
    let vectors = vectors();
    let cases = vectors["deskLocal"].as_array().unwrap();
    assert!(!cases.is_empty());
    for case in cases {
        let desk: DeskId = serde_json::from_value(case["desk"].clone()).unwrap();
        let hits = catalog_hits(catalog, case["prompt"].as_str().unwrap());
        assert_eq!(case["result"]["text"], local_reply(desk, &hits), "{case}");
        let (ours, theirs) = (json!(hits), &case["result"]["hits"]);
        for (ours, theirs) in ours
            .as_array()
            .unwrap()
            .iter()
            .zip(theirs.as_array().unwrap())
        {
            assert_eq!(ours["id"], theirs["id"], "{case}");
            assert_eq!(ours["excerpt"], theirs["excerpt"], "{case}");
            assert_eq!(ours["score"].as_f64(), theirs["score"].as_f64(), "{case}");
        }
    }
}

#[test]
fn prompts_and_limits_match_the_typescript() {
    let vectors = vectors();
    let constants = &vectors["constants"];
    assert_eq!(constants["SYSTEM_PREAMBLE"], SYSTEM_PREAMBLE);
    assert_eq!(constants["CHAT_AUDIT_POLICY_VERSION"], POLICY_VERSION);
    assert_eq!(constants["AUDIT_RETENTION_DAYS"], RETENTION_DAYS);
    assert_eq!(constants["MAX_TURNS"], MAX_TURNS);
    assert_eq!(constants["MAX_CHAT_BYTES"], MAX_CHAT_BYTES);
    assert_eq!(constants["MAX_MESSAGE_CHARS"], MAX_MESSAGE_CHARS);

    // The vectors predate the shared prompt module, so the source decides.
    let source = include_str!("../../../../src/lib/chat-surfaces.ts");
    let has = |prompt: &str| assert!(source.contains(prompt), "{prompt}");
    has(AGENT_PROMPT);
    for desk in [
        DeskId::Abbey,
        DeskId::Aviva,
        DeskId::Abi,
        DeskId::Quesar,
        DeskId::Wdbx,
    ] {
        has(&format!("{}:", desk.name()));
        has(desk_prompt(desk));
    }
    for persona in [PersonaId::Abbey, PersonaId::Aviva, PersonaId::Abi] {
        has(persona_prompt(persona));
    }
}

#[test]
fn telemetry_summaries_match_the_typescript() {
    let vectors = vectors();
    for case in vectors["telemetry"].as_array().unwrap() {
        let rows = case["rows"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| {
                let count = &row["count"];
                let count = count
                    .as_i64()
                    .or_else(|| count.as_str().and_then(|c| c.parse().ok()));
                (row["event"].as_str().unwrap().to_owned(), count.unwrap())
            })
            .collect();
        assert_eq!(json!(summarize(rows)), case["result"]);
    }
}
