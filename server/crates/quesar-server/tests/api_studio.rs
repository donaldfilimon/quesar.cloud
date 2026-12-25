//! Studio documents, interfaces, experiments, agents in chat, API keys and
//! `/api/v1` over a real database.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use common::{Harness, KEY, Scripted};
use quesar_services::llm::LlmError;
use serde_json::{Value, json};
use time::Duration;

const ENV: &[(&str, &str)] = &[("APP_ENCRYPTION_KEY", KEY)];

async fn harness() -> (Harness, Arc<Scripted>) {
    let llm = Arc::new(Scripted::default());
    (Harness::with_llm(ENV, llm.clone()).await, llm)
}

fn note(title: &str) -> Value {
    json!({ "title": title, "format": "text", "body": "b" })
}

async fn save(h: &Harness, cookie: &str, kind: &str, content: Value) -> Value {
    let input = json!({ "kind": kind, "content": content });
    let saved = h.result(cookie, "studio.saveStudio", input).await;
    assert_eq!(saved["ok"], true, "{saved}");
    saved["document"].clone()
}

async fn resave(h: &Harness, cookie: &str, id: &Value, head: i64, title: &str) -> Value {
    let input = json!({ "kind": "artifact", "id": id, "head": head, "content": note(title) });
    h.result(cookie, "studio.saveStudio", input).await
}

async fn step(h: &Harness, cookie: &str, id: &Value, head: i64, direction: &str) -> Value {
    let input = json!({ "kind": "artifact", "id": id, "head": head, "direction": direction });
    h.result(cookie, "studio.stepStudio", input).await
}

fn agent(title: &str, tools: Value) -> Value {
    json!({ "title": title, "description": "", "instructions": format!("be {title}"), "tools": tools })
}

async fn count(h: &Harness, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql).fetch_one(&h.db.pool).await.unwrap()
}

#[tokio::test]
async fn documents_are_sealed_versioned_and_undoable() {
    let (h, _) = harness().await;
    let cookie = h.sign_up("doc@example.com").await.session_cookie().unwrap();
    let doc = save(&h, &cookie, "artifact", note("one-teal-otter")).await;
    assert_eq!((&doc["head"], &doc["canUndo"]), (&json!(1), &json!(false)));
    assert_eq!(doc["kind"], "artifact");
    let sealed: String = sqlx::query_scalar("select sealed from studio_versions")
        .fetch_one(&h.db.pool)
        .await
        .unwrap();
    assert!(!sealed.contains("teal"));

    let id = &doc["id"];
    resave(&h, &cookie, id, 1, "two").await;
    resave(&h, &cookie, id, 2, "three").await;
    let back = step(&h, &cookie, id, 3, "undo").await;
    assert_eq!(back["document"]["content"]["title"], "two");
    assert_eq!(back["document"]["canRedo"], true);
    let again = step(&h, &cookie, id, 2, "redo").await;
    assert_eq!(again["document"]["content"]["title"], "three");
    assert_eq!(step(&h, &cookie, id, 3, "redo").await["reason"], "conflict");
    step(&h, &cookie, id, 3, "undo").await;
    // Saving after an undo drops what it left behind.
    let branch = resave(&h, &cookie, id, 2, "four").await;
    assert_eq!(branch["document"]["canRedo"], false);
    let head = branch["document"]["head"].as_i64().unwrap();
    let back = step(&h, &cookie, id, head, "undo").await;
    assert_eq!(back["document"]["content"]["title"], "two");

    assert_eq!(
        resave(&h, &cookie, id, 1, "stale").await["reason"],
        "conflict"
    );
    assert_eq!(resave(&h, &cookie, id, 2, " ").await["reason"], "invalid");
    let read = json!({ "kind": "artifact", "id": id });
    let read = h.result(&cookie, "studio.readStudio", read).await;
    assert_eq!(read["document"]["content"]["title"], "two");
    h.finish().await;
}

#[tokio::test]
async fn only_the_latest_versions_and_a_bounded_number_of_documents_are_kept() {
    let (h, _) = harness().await;
    let cookie = h.sign_up("cap@example.com").await.session_cookie().unwrap();
    let doc = save(&h, &cookie, "artifact", note("v1")).await;
    for head in 1..=52 {
        // Past the general request limit's window.
        h.clock.advance(std::time::Duration::from_secs(1));
        assert_eq!(
            resave(&h, &cookie, &doc["id"], head, "next").await["ok"],
            true
        );
    }
    assert_eq!(count(&h, "select count(*) from studio_versions").await, 50);
    assert_eq!(
        count(&h, "select min(version)::int8 from studio_versions").await,
        4
    );
    sqlx::query(
        "insert into studio_documents (id, user_id, kind, head)
         select 'fill-' || n, user_id, 'project', 1 from studio_documents, generate_series(1, 199) n",
    )
    .execute(&h.db.pool)
    .await
    .unwrap();
    let input = json!({ "kind": "artifact", "content": note("over") });
    let refused = h.result(&cookie, "studio.saveStudio", input).await;
    assert_eq!(refused["reason"], "limit");
    h.finish().await;
}

#[tokio::test]
async fn another_users_documents_are_invisible_and_cannot_be_linked() {
    let (h, _) = harness().await;
    let mine = h
        .sign_up("mine@example.com")
        .await
        .session_cookie()
        .unwrap();
    let theirs = h
        .sign_up("theirs@example.com")
        .await
        .session_cookie()
        .unwrap();
    let doc = save(&h, &mine, "artifact", note("private")).await;
    let project = json!({ "title": "P", "description": "" });
    let project = save(&h, &mine, "project", project).await;
    let id = &doc["id"];
    let list = h.result(&theirs, "studio.listStudio", json!(null)).await;
    assert_eq!(list["documents"], json!([]));
    assert_eq!(resave(&h, &theirs, id, 1, "x").await["reason"], "not_found");
    assert_eq!(
        step(&h, &theirs, id, 1, "undo").await["reason"],
        "not_found"
    );
    for (name, input) in [
        ("studio.readStudio", json!({ "kind": "artifact", "id": id })),
        ("studio.deleteStudio", json!({ "id": id })),
        ("studio.readInterfaceData", json!({ "id": id })),
    ] {
        assert_eq!(h.result(&theirs, name, input).await["reason"], "not_found");
    }
    let link = |content: Value| json!({ "kind": "artifact", "projectId": project["id"], "content": content });
    let refused = h
        .result(&theirs, "studio.saveStudio", link(note("x")))
        .await;
    assert_eq!(refused["reason"], "invalid");

    let linked = h.result(&mine, "studio.saveStudio", link(note("in"))).await;
    assert_eq!(linked["document"]["projectId"], project["id"]);
    let gone = json!({ "id": project["id"] });
    h.result(&mine, "studio.deleteStudio", gone).await;
    let read = json!({ "kind": "artifact", "id": linked["document"]["id"] });
    let read = h.result(&mine, "studio.readStudio", read).await;
    assert_eq!(read["document"]["projectId"], json!(null));

    // Results are never client-written, and an update names its version.
    for input in [
        json!({ "kind": "experiment", "content": {} }),
        json!({ "kind": "artifact", "id": id, "content": note("x") }),
        json!({ "kind": "artifact", "id": "x", "head": 1, "content": note("x") }),
    ] {
        let refused = h.call(&mine, "studio.saveStudio", input).await;
        assert_eq!(refused.status, StatusCode::BAD_REQUEST);
    }
    h.finish().await;
}

#[tokio::test]
async fn without_a_key_nothing_is_stored() {
    let h = Harness::new().await;
    let cookie = h
        .sign_up("nokey@example.com")
        .await
        .session_cookie()
        .unwrap();
    let input = json!({ "kind": "artifact", "content": note("x") });
    let refused = h.result(&cookie, "studio.saveStudio", input).await;
    assert_eq!(refused["reason"], "encryption_not_configured");
    assert_eq!(count(&h, "select count(*) from studio_documents").await, 0);
    h.finish().await;
}

#[tokio::test]
async fn an_interface_draft_is_validated_and_reads_only_its_own_sources() {
    let (h, llm) = harness().await;
    let (cookie, _) = h.consenting("ui@example.com").await;
    let (other, _) = h.consenting("ui2@example.com").await;
    let page = json!({ "schemaVersion": 1, "title": "T", "root": [
        { "type": "metric", "source": "exchanges.count" },
        { "type": "stack", "children": [{ "type": "feed", "source": "artifacts.recent", "limit": 1 }] },
    ] });
    llm.push(Scripted::text(&format!("```json\n{page}\n```")));
    let ask = json!({ "request": "a page" });
    let draft = h
        .result(&cookie, "studio.draftInterface", ask.clone())
        .await;
    assert_eq!(draft["document"], page);
    assert_eq!(count(&h, "select count(*) from studio_documents").await, 0);
    llm.push(Scripted::text("Sure! Here is your page."));
    let bad = h.result(&cookie, "studio.draftInterface", ask).await;
    assert_eq!(bad["reason"], "invalid_draft");

    save(&h, &cookie, "artifact", note("first")).await;
    h.clock.advance(std::time::Duration::from_secs(1));
    save(&h, &cookie, "artifact", note("second")).await;
    save(&h, &other, "artifact", note("not yours")).await;
    let saved = save(&h, &cookie, "interface", page).await;
    let data = json!({ "id": saved["id"] });
    let data = h.result(&cookie, "studio.readInterfaceData", data).await;
    assert_eq!(data["data"]["metrics"], json!({ "exchanges.count": 2 }));
    let feeds = data["data"]["feeds"].as_object().unwrap();
    assert_eq!(feeds.len(), 1);
    assert_eq!(feeds["artifacts.recent"].as_array().unwrap().len(), 1);
    assert_eq!(feeds["artifacts.recent"][0]["label"], "second");
    h.finish().await;
}

#[tokio::test]
async fn an_agent_chats_with_its_stored_instructions_and_granted_tools() {
    let (h, llm) = harness().await;
    let (cookie, _) = h.consenting("agent@example.com").await;
    let (other, _) = h.consenting("agent2@example.com").await;
    let plain = save(&h, &cookie, "agent", agent("plain", json!([]))).await;
    let finder = save(
        &h,
        &cookie,
        "agent",
        agent("finder", json!(["searchCatalog"])),
    )
    .await;
    let ask = |id: &Value| {
        json!({
            "messages": [{ "role": "user", "parts": [{ "type": "text", "text": "hi" }] }],
            "surface": "agent", "agentId": id, "instructions": "ignored", "tools": ["shell"],
            "conversationId": "00000000-0000-4000-8000-0000000000aa",
        })
        .to_string()
    };
    for (who, id, status) in [
        (&cookie, &plain["id"], 200),
        (&cookie, &finder["id"], 200),
        (&other, &plain["id"], 404),
        (&cookie, &json!(null), 404),
        (&cookie, &json!("x"), 400),
    ] {
        let reply = h
            .request(Method::POST, "/api/chat", &ask(id), &[("cookie", who)])
            .await;
        assert_eq!(reply.status.as_u16(), status, "{}", reply.text());
    }
    {
        let requests = llm.requests.lock().unwrap();
        assert_eq!(requests.len(), 2);
        assert!(requests[0].system.ends_with("\n\nbe plain"));
        assert!(!requests[0].system.contains("ignored"));
        assert!(requests[0].search.is_none() && requests[1].search.is_some());
    }
    let audits = h.result(&cookie, "console.listMyAudits", json!(null)).await;
    let id = json!({ "id": audits[1]["id"] });
    let audit = h.result(&cookie, "console.readMyAudit", id).await;
    assert_eq!(audit["audit"]["content"]["instructions"], "be plain");
    h.finish().await;
}

#[tokio::test]
async fn an_experiment_records_what_happened_and_only_the_rating_changes() {
    let (h, llm) = harness().await;
    let (cookie, _) = h.consenting("lab@example.com").await;
    let a = save(&h, &cookie, "agent", agent("a", json!([]))).await["id"].clone();
    let b = save(&h, &cookie, "agent", agent("b", json!([]))).await["id"].clone();
    let run =
        |ids: Value| json!({ "prompt": " compare\n this ", "agentIds": ids, "projectId": null });
    let same = h.result(&cookie, "studio.runLab", run(json!([a, a]))).await;
    assert_eq!(same["reason"], "invalid");

    llm.push(Scripted::text("answer"));
    llm.push(Err(LlmError::Provider("detail".into())));
    let done = h.result(&cookie, "studio.runLab", run(json!([a, b]))).await;
    let document = &done["document"];
    assert_eq!(document["content"]["title"], "compare this");
    // The agents run at the same time, so either may take the first reply.
    let runs = document["content"]["runs"].as_array().unwrap();
    assert_eq!(runs.len(), 2);
    let answered = runs.iter().find(|run| run["ok"] == true).unwrap();
    let failed = runs.iter().find(|run| run["ok"] == false).unwrap();
    assert_eq!(answered["model"], "xai / test-model");
    assert!(!failed["message"].as_str().unwrap().contains("detail"));

    let rate = |head: i64, preferred: &Value| {
        json!({ "id": document["id"], "head": head, "preferred": preferred,
                "notes": "n", "projectId": null, "runs": [] })
    };
    let refused = h
        .result(&cookie, "studio.rateLab", rate(1, &failed["agentId"]))
        .await;
    assert_eq!(refused["reason"], "invalid", "that agent did not answer");
    let rated = h
        .result(&cookie, "studio.rateLab", rate(1, &answered["agentId"]))
        .await;
    assert_eq!(
        rated["document"]["content"]["preferred"],
        answered["agentId"]
    );
    assert_eq!(
        rated["document"]["content"]["runs"],
        document["content"]["runs"]
    );

    for _ in 0..2 {
        llm.push(Err(LlmError::Provider("detail".into())));
    }
    let none = h.result(&cookie, "studio.runLab", run(json!([a, b]))).await;
    assert_eq!(none["reason"], "provider_error");
    let kept = "select count(*) from studio_documents where kind = 'experiment'";
    assert_eq!(count(&h, kept).await, 1);
    h.finish().await;
}

async fn v1(h: &Harness, path: &str, headers: &[(&str, &str)]) -> common::Reply {
    h.request(
        Method::GET,
        &format!("/api/v1/artifacts{path}"),
        "",
        headers,
    )
    .await
}

async fn new_key(h: &Harness, cookie: &str) -> String {
    let input = json!({ "name": "ci", "days": 30 });
    let made = h.result(cookie, "studio.createApiKey", input).await;
    format!("Bearer {}", made["key"].as_str().unwrap())
}

#[tokio::test]
async fn a_key_reads_its_owners_artifacts_and_nothing_else() {
    let (h, _) = harness().await;
    let owner = h.sign_up("key@example.com").await.session_cookie().unwrap();
    let other = h
        .sign_up("key2@example.com")
        .await
        .session_cookie()
        .unwrap();
    let mine = save(&h, &owner, "artifact", note("mine")).await;
    let theirs = save(&h, &other, "artifact", note("theirs")).await;
    let secret = save(&h, &owner, "agent", agent("a", json!([]))).await;
    let key = new_key(&h, &owner).await;
    let auth = [("authorization", key.as_str())];

    let list = v1(&h, "", &auth).await;
    assert_eq!(list.status, StatusCode::OK);
    assert_eq!(list.headers["cache-control"], "no-store");
    assert!(!list.headers.contains_key("access-control-allow-origin"));
    assert_eq!(list.json()["artifacts"].as_array().unwrap().len(), 1);
    assert_eq!(list.json()["artifacts"][0]["title"], "mine");
    let path = |doc: &Value| format!("/{}", doc["id"].as_str().unwrap());
    let read = v1(&h, &path(&mine), &auth).await;
    assert_eq!(
        (&read.json()["body"], &read.json()["version"]),
        (&json!("b"), &json!(1))
    );
    for hidden in [&theirs, &secret] {
        assert_eq!(
            v1(&h, &path(hidden), &auth).await.status,
            StatusCode::NOT_FOUND
        );
    }
    // A session is not a key.
    let cookie = v1(&h, "", &[("cookie", owner.as_str())]).await;
    assert_eq!(cookie.status, StatusCode::UNAUTHORIZED);
    assert_eq!(cookie.headers["www-authenticate"], "Bearer");

    let raw = key.strip_prefix("Bearer ").unwrap();
    let row: String = sqlx::query_scalar("select to_jsonb(k)::text from api_keys k")
        .fetch_one(&h.db.pool)
        .await
        .unwrap();
    assert!(!row.contains(&raw[4..40]));
    let listed = h.call(&owner, "studio.listApiKeys", json!(null)).await;
    assert!(!listed.text().contains(&raw[4..40]));
    assert!(listed.result()[0]["lastUsedAt"].is_string());
    h.finish().await;
}

#[tokio::test]
async fn revoked_expired_and_malformed_keys_are_refused_and_keys_are_capped() {
    let (h, _) = harness().await;
    let owner = h
        .sign_up("revoke@example.com")
        .await
        .session_cookie()
        .unwrap();
    let other = h
        .sign_up("revoke2@example.com")
        .await
        .session_cookie()
        .unwrap();
    let key = new_key(&h, &owner).await;
    let id = h.result(&owner, "studio.listApiKeys", json!(null)).await[0]["id"].clone();
    let revoke = json!({ "id": id });
    let no = h
        .result(&other, "studio.revokeApiKey", revoke.clone())
        .await;
    assert_eq!(no, json!({ "ok": false }));
    let status = |key: String| {
        let h = &h;
        async move { v1(h, "", &[("authorization", &key)]).await.status }
    };
    assert_eq!(status(key.clone()).await, StatusCode::OK);
    h.result(&owner, "studio.revokeApiKey", revoke).await;
    assert_eq!(status(key).await, StatusCode::UNAUTHORIZED);

    let expiring = new_key(&h, &owner).await;
    let unknown = format!("Bearer qsr_{}", "A".repeat(43));
    let basic = expiring.replace("Bearer", "Basic");
    for bad in ["Bearer x".to_owned(), "Bearer".to_owned(), unknown, basic] {
        assert_eq!(status(bad).await, StatusCode::UNAUTHORIZED);
    }
    for _ in 0..9 {
        new_key(&h, &owner).await;
    }
    let input = json!({ "name": "extra", "days": 30 });
    let over = h.result(&owner, "studio.createApiKey", input).await;
    assert_eq!(over["reason"], "limit");
    let odd = json!({ "name": "x", "days": 9999 });
    let odd = h.call(&owner, "studio.createApiKey", odd).await;
    assert_eq!(odd.status, StatusCode::BAD_REQUEST);

    let mut allowed = 0;
    while status(expiring.clone()).await == StatusCode::OK {
        allowed += 1;
        assert!(allowed < 100, "no limit");
    }
    let limited = v1(&h, "", &[("authorization", &expiring)]).await;
    assert_eq!(limited.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(limited.headers["retry-after"], "60");
    h.clock.set(common::T0 + Duration::days(30));
    assert_eq!(status(expiring).await, StatusCode::UNAUTHORIZED);
    h.finish().await;
}
