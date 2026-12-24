//! `/api/workspace/*` against an in-process provider.

mod common;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::to_bytes;
use axum::extract::{Request, State};
use axum::http::{Method, StatusCode};
use axum::response::{IntoResponse, Response};
use common::{Harness, KEY, NoDatabase, ORIGIN, PASSWORD, Reply};
use quesar_server::api::functions;
use quesar_services::crypto::SealingKeys;
use quesar_services::workspace::{Endpoints, WorkspaceConfig, WorkspaceService};
use serde_json::{Value, json};
use tokio::sync::Notify;
use url::Url;

const CLIENTS: [(&str, &str); 5] = [
    ("APP_ENCRYPTION_KEY", KEY),
    ("GOOGLE_OAUTH_CLIENT_ID", "google-id"),
    ("GOOGLE_OAUTH_CLIENT_SECRET", "google-secret"),
    ("MICROSOFT_OAUTH_CLIENT_ID", "ms-id"),
    ("MICROSOFT_OAUTH_CLIENT_SECRET", "ms-secret"),
];
const OTHER_KEY: &str = "BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU=";

#[derive(Debug, Clone)]
struct Seen {
    path: String,
    query: HashMap<String, String>,
    form: HashMap<String, String>,
    bearer: String,
}

#[derive(Default)]
struct Provider {
    /// Answers by path; a path without one is 500.
    answers: Mutex<HashMap<String, (u16, Value)>>,
    seen: Mutex<Vec<Seen>>,
    /// Paths that wait for `release`; `arrived` says one is waiting.
    held: Mutex<Vec<String>>,
    arrived: Notify,
    release: Notify,
}

impl Provider {
    fn answer(&self, path: &str, status: u16, body: Value) {
        let mut answers = self.answers.lock().unwrap();
        answers.insert(path.to_owned(), (status, body));
    }

    fn hold(&self, path: &str) {
        self.held.lock().unwrap().push(path.to_owned());
    }

    fn seen(&self, path: &str) -> Vec<Seen> {
        let seen = self.seen.lock().unwrap();
        seen.iter().filter(|s| s.path == path).cloned().collect()
    }

    fn calls(&self) -> usize {
        self.seen.lock().unwrap().len()
    }
}

async fn serve(State(provider): State<Arc<Provider>>, request: Request) -> Response {
    let (parts, body) = request.into_parts();
    let body = to_bytes(body, 1 << 20).await.unwrap();
    let pairs = |bytes: &[u8]| url::form_urlencoded::parse(bytes).into_owned().collect();
    let path = parts.uri.path().to_owned();
    provider.seen.lock().unwrap().push(Seen {
        path: path.clone(),
        query: pairs(parts.uri.query().unwrap_or_default().as_bytes()),
        form: pairs(&body),
        bearer: parts
            .headers
            .get("authorization")
            .map(|v| v.to_str().unwrap().to_owned())
            .unwrap_or_default(),
    });
    let held = provider.held.lock().unwrap().contains(&path);
    if held {
        provider.arrived.notify_one();
        provider.release.notified().await;
    }
    let answer = provider.answers.lock().unwrap().get(&path).cloned();
    let (status, body) = answer.unwrap_or((500, json!({ "error": "leaky-provider-words" })));
    (StatusCode::from_u16(status).unwrap(), axum::Json(body)).into_response()
}

struct World {
    h: Harness,
    provider: Arc<Provider>,
}

async fn world_with(extra: &[(&str, &str)], deadline: Duration) -> World {
    let provider = Arc::new(Provider::default());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let app = Router::new().fallback(serve).with_state(provider.clone());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });

    provider.answer("/g/token", 200, token("g-access", Some("g-refresh")));
    provider.answer("/g/revoke", 200, json!({}));
    provider.answer("/g/me", 200, json!({ "email": "ada@drive.example" }));
    provider.answer("/g/files", 200, json!({ "files": [drive_row("1")] }));
    provider.answer("/m/token", 200, token("m-access", Some("m-refresh")));
    provider.answer(
        "/m/me",
        200,
        json!({ "mail": null, "userPrincipalName": "ada@ms.example" }),
    );
    provider.answer(
        "/m/files",
        200,
        json!({ "value": [
            { "id": "new", "name": "New.pdf", "webUrl": "https://s/new", "file": { "mimeType": "application/pdf" },
              "lastModifiedDateTime": "2026-11-09T00:00:00Z", "size": 3 },
            { "id": "old", "name": "Old.pdf", "webUrl": "https://s/old", "file": {},
              "lastModifiedDateTime": "2026-01-01T00:00:00Z" },
        ] }),
    );

    let h = Harness::with_services(extra, move |services, config| {
        let read = |name: &str| config.environment.read(name);
        let mut workspace = WorkspaceConfig::from_lookup(read, false);
        workspace.listing_deadline = deadline;
        workspace.endpoints = Endpoints {
            google_authorize: format!("{base}/g/authorize"),
            google_token: format!("{base}/g/token"),
            google_revoke: format!("{base}/g/revoke"),
            google_identity: format!("{base}/g/me"),
            google_files: format!("{base}/g/files"),
            microsoft_authorize: format!("{base}/m/authorize"),
            microsoft_token: format!("{base}/m/token"),
            microsoft_identity: format!("{base}/m/me"),
            microsoft_files: format!("{base}/m/files"),
        };
        services.set_workspace(Arc::new(WorkspaceService::new(
            services.pool.clone(),
            SealingKeys::new(read("APP_ENCRYPTION_KEY"), None),
            workspace,
            reqwest::Client::builder().no_proxy().build().unwrap(),
            services.clock.clone(),
        )));
    })
    .await;
    World { h, provider }
}

async fn world() -> World {
    world_with(&CLIENTS, Duration::from_secs(15)).await
}

fn token(access: &str, refresh: Option<&str>) -> Value {
    json!({ "access_token": access, "refresh_token": refresh, "expires_in": 3600, "scope": "granted" })
}

fn drive_row(id: &str) -> Value {
    json!({
        "id": id, "name": "Plan", "mimeType": "application/pdf", "size": "42",
        "modifiedTime": "2026-11-09T10:00:00Z", "webViewLink": "https://d/1", "internal": "hidden",
    })
}

impl World {
    async fn user(&self, email: &str) -> (String, String) {
        let cookie = self.h.sign_up(email).await.session_cookie().unwrap();
        let id = sqlx::query_scalar(r#"select id from "user" where email = $1"#)
            .bind(email)
            .fetch_one(&self.h.db.pool)
            .await
            .unwrap();
        (cookie, id)
    }

    async fn get(&self, cookie: &str, path: &str) -> Reply {
        let path = format!("/api/workspace{path}");
        self.h
            .request(Method::GET, &path, "", &[("cookie", cookie)])
            .await
    }

    async fn json(&self, cookie: &str, path: &str) -> Value {
        let reply = self.get(cookie, path).await;
        assert_eq!(reply.status, StatusCode::OK, "{path}: {}", reply.text());
        assert_eq!(reply.headers["cache-control"], "private, no-store");
        reply.json()
    }

    async fn disconnect(&self, cookie: &str, provider: &str) -> Reply {
        let path = format!("/api/workspace/disconnect/{provider}");
        self.h
            .request(Method::POST, &path, "", &[("cookie", cookie)])
            .await
    }

    /// Starts a flow: the authorize URL's query and the flow cookie pair.
    async fn start(&self, cookie: &str, provider: &str) -> (HashMap<String, String>, String) {
        let reply = self.get(cookie, &format!("/connect/{provider}")).await;
        assert_eq!(reply.status, StatusCode::FOUND, "{}", reply.text());
        let url = Url::parse(&location(&reply)).unwrap();
        (url.query_pairs().into_owned().collect(), flow_pair(&reply))
    }

    async fn callback(&self, cookies: &str, provider: &str, query: &str) -> Reply {
        let reply = self
            .get(cookies, &format!("/callback/{provider}?{query}"))
            .await;
        assert_eq!(reply.status, StatusCode::FOUND, "{}", reply.text());
        assert_eq!(reply.headers["cache-control"], "no-store");
        let cleared =
            "__Host-quesar_workspace_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
        assert!(reply.set_cookies().contains(&cleared.to_owned()));
        reply
    }

    async fn connect(&self, cookie: &str, provider: &str) -> String {
        let (query, flow) = self.start(cookie, provider).await;
        let reply = self
            .callback(
                &format!("{cookie}; {flow}"),
                provider,
                &format!("code=the-code&state={}", query["state"]),
            )
            .await;
        location(&reply)
    }

    async fn sealed(&self, user: &str, provider: &str) -> Option<String> {
        sqlx::query_scalar(
            "select sealed from workspace_connections where user_id = $1 and provider = $2",
        )
        .bind(user)
        .bind(provider)
        .fetch_optional(&self.h.db.pool)
        .await
        .unwrap()
    }

    fn open(&self, sealed: &str, provider: &str, user: &str) -> String {
        SealingKeys::new(Some(KEY), None)
            .open(sealed, &format!("workspace:{provider}:{user}"))
            .unwrap()
            .to_string()
    }
}

fn location(reply: &Reply) -> String {
    reply.headers["location"].to_str().unwrap().to_owned()
}

fn flow_pair(reply: &Reply) -> String {
    let cookies = reply.set_cookies();
    let cookie = cookies
        .iter()
        .find(|c| c.starts_with("__Host-quesar_workspace_state="))
        .unwrap();
    assert!(
        cookie.ends_with("; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax"),
        "{cookie}"
    );
    cookie.split(';').next().unwrap().to_owned()
}

fn page(query: &str) -> String {
    format!("{ORIGIN}/console/workspace?{query}")
}

#[tokio::test]
async fn a_whole_connection_from_connect_to_disconnect() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    let (query, flow) = w.start(&cookie, "google").await;
    let redirect_uri = format!("{ORIGIN}/api/workspace/callback/google");
    assert_eq!(query["client_id"], "google-id");
    assert_eq!(query["redirect_uri"], redirect_uri);
    assert_eq!(query["code_challenge_method"], "S256");
    assert_eq!(
        (&*query["access_type"], &*query["prompt"]),
        ("offline", "consent")
    );
    // The cookie holds only the browser binding, never the state.
    assert!(!flow.contains(&query["state"]));

    let both = format!("{cookie}; {flow}");
    let done = format!("code=the-code&state={}", query["state"]);
    let reply = w.callback(&both, "google", &done).await;
    assert_eq!(location(&reply), page("connected=google"));

    let exchange = &w.provider.seen("/g/token")[0].form;
    assert_eq!(exchange["grant_type"], "authorization_code");
    assert_eq!(exchange["code"], "the-code");
    assert_eq!(exchange["redirect_uri"], redirect_uri);
    assert_eq!(exchange["client_secret"], "google-secret");
    let verifier =
        quesar_auth::oauth::pkce::Verifier::from_stored(exchange["code_verifier"].clone());
    assert_eq!(verifier.challenge(), query["code_challenge"]);
    let sealed = w.sealed(&user, "google").await.unwrap();
    assert!(sealed.starts_with("v1.") && !sealed.contains("g-refresh"));
    assert_eq!(w.open(&sealed, "google", &user), "g-refresh");

    // The same callback again spends nothing.
    let replay = w.callback(&both, "google", &done).await;
    assert_eq!(location(&replay), page("error=invalid_state"));
    assert_eq!(w.provider.seen("/g/token").len(), 1);

    let listed = w.json(&cookie, "/connections").await;
    assert_eq!(
        listed["providers"][0],
        json!({
            "provider": "google", "label": "Google Drive", "configured": true, "reason": null,
            "connected": true, "stored": true, "accountEmail": "ada@drive.example",
            "scope": "granted", "connectedAt": "2026-11-10T12:00:00.000Z",
        })
    );
    assert_eq!(listed["providers"][1]["provider"], "microsoft");
    assert_eq!(listed["providers"][1]["connected"], false);
    let (other, _) = w.user("eve@example.com").await;
    let theirs = w.json(&other, "/connections").await;
    assert_eq!(theirs["providers"][0]["stored"], false);
    assert_eq!(theirs["providers"][0]["accountEmail"], Value::Null);

    let files = w.json(&cookie, "/drive?days=7").await;
    assert_eq!(
        files,
        json!({ "ok": true, "connected": true, "files": [{
            "id": "google-drive:1", "title": "Plan", "kind": "pdf", "source": "google-drive",
            "modified": "2026-11-09T10:00:00.000Z", "sizeBytes": 42, "url": "https://d/1", "owner": null,
        }] })
    );
    let listing = &w.provider.seen("/g/files")[0];
    assert_eq!(
        listing.query["q"],
        "trashed = false and modifiedTime > '2026-11-03T12:00:00.000Z'"
    );
    assert_eq!(listing.bearer, "Bearer g-access");
    // The second listing uses the cached token; an expired one is refreshed.
    w.json(&cookie, "/drive").await;
    assert_eq!(w.provider.seen("/g/token").len(), 2);
    w.h.clock.advance(Duration::from_secs(3541));
    w.json(&cookie, "/drive").await;
    assert_eq!(w.provider.seen("/g/token").len(), 3);
    assert_eq!(
        w.provider.seen("/g/token")[2].form["refresh_token"],
        "g-refresh"
    );

    let reply = w.disconnect(&cookie, "google").await;
    assert_eq!(
        reply.json(),
        json!({ "ok": true, "removed": true, "revoked": true })
    );
    assert_eq!(w.provider.seen("/g/revoke")[0].form["token"], "g-refresh");
    let again = w.disconnect(&cookie, "google").await;
    assert_eq!(
        again.json(),
        json!({ "ok": true, "removed": false, "revoked": false })
    );
    assert_eq!(
        w.json(&cookie, "/drive").await,
        json!({ "ok": true, "connected": false, "reason": "not_connected", "files": [] })
    );
    w.h.finish().await;
}

#[tokio::test]
async fn microsoft_filters_by_date_and_is_never_revoked() {
    let w = world().await;
    let (cookie, _) = w.user("ada@example.com").await;
    assert_eq!(
        w.connect(&cookie, "microsoft").await,
        page("connected=microsoft")
    );
    let listed = w.json(&cookie, "/connections").await;
    assert_eq!(listed["providers"][1]["accountEmail"], "ada@ms.example");
    let files = w.json(&cookie, "/sharepoint").await;
    assert_eq!(files["files"].as_array().unwrap().len(), 1);
    assert_eq!(files["files"][0]["id"], "sharepoint:new");
    assert_eq!(w.provider.seen("/m/files")[0].query["$top"], "100");
    let calls = w.provider.calls();
    let reply = w.disconnect(&cookie, "microsoft").await;
    assert_eq!(
        reply.json(),
        json!({ "ok": true, "removed": true, "revoked": false })
    );
    assert_eq!(w.provider.calls(), calls);
    w.h.finish().await;
}

#[tokio::test]
async fn a_callback_that_is_not_this_flow_is_refused_without_an_exchange() {
    let w = world().await;
    let (ada, _) = w.user("ada@example.com").await;
    let (eve, _) = w.user("eve@example.com").await;
    let refused = page("error=invalid_state");

    // No flow cookie, another browser's, another user, another provider.
    let (query, flow) = w.start(&ada, "google").await;
    let done = format!("code=c&state={}", query["state"]);
    let as_eve = w.callback(&format!("{eve}; {flow}"), "google", &done).await;
    assert_eq!(location(&as_eve), refused);
    let wrong = w
        .callback(&format!("{ada}; {flow}"), "microsoft", &done)
        .await;
    assert_eq!(location(&wrong), refused);
    assert_eq!(location(&w.callback(&ada, "google", &done).await), refused);
    // That attempt consumed it.
    let late = w.callback(&format!("{ada}; {flow}"), "google", &done).await;
    assert_eq!(location(&late), refused);

    // Expired.
    let (query, flow) = w.start(&ada, "google").await;
    w.h.clock.advance(Duration::from_secs(601));
    let done = format!("code=c&state={}", query["state"]);
    let expired = w.callback(&format!("{ada}; {flow}"), "google", &done).await;
    assert_eq!(location(&expired), refused);

    // Replaced by a newer one.
    let (first, first_flow) = w.start(&ada, "google").await;
    w.start(&ada, "google").await;
    let done = format!("code=c&state={}", first["state"]);
    let replaced = w
        .callback(&format!("{ada}; {first_flow}"), "google", &done)
        .await;
    assert_eq!(location(&replaced), refused);

    assert_eq!(w.provider.calls(), 0);
    w.h.finish().await;
}

#[tokio::test]
async fn every_failed_callback_says_why() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    for (provider, query, code) in [
        ("dropbox", "code=c&state=s", "unknown_provider"),
        ("google", "error=access_denied", "access_denied"),
        (
            "google",
            "error=a%26connected%3Dgoogle",
            "a%26connected%3Dgoogle",
        ),
        ("google", "state=s", "missing_code"),
        ("google", "code=c", "invalid_state"),
    ] {
        let reply = w.callback(&cookie, provider, query).await;
        assert_eq!(location(&reply), page(&format!("error={code}")));
    }
    w.provider.answer("/g/token", 200, token("a", None));
    assert_eq!(
        w.connect(&cookie, "google").await,
        page("error=no_refresh_token")
    );
    w.provider
        .answer("/g/token", 400, json!({ "error": "leaky-provider-words" }));
    assert_eq!(
        w.connect(&cookie, "google").await,
        page("error=connection_failed")
    );
    assert!(w.sealed(&user, "google").await.is_none());

    // An unreadable identity does not fail the connection.
    w.provider.answer("/g/token", 200, token("a", Some("r")));
    w.provider.answer("/g/me", 500, json!({}));
    assert_eq!(w.connect(&cookie, "google").await, page("connected=google"));
    let listed = w.json(&cookie, "/connections").await;
    assert_eq!(listed["providers"][0]["accountEmail"], Value::Null);
    w.h.finish().await;
}

#[tokio::test]
async fn an_unconfigured_server_says_so_and_calls_nobody() {
    for (extra, reason) in [
        (&CLIENTS[..1], "provider_not_configured"),
        (&CLIENTS[1..], "encryption_not_configured"),
    ] {
        let w = world_with(extra, Duration::from_secs(15)).await;
        let (cookie, _) = w.user("ada@example.com").await;
        let reply = w.get(&cookie, "/connect/google").await;
        assert_eq!(location(&reply), page(&format!("error={reason}")));
        assert!(reply.set_cookies().is_empty());
        let listed = w.json(&cookie, "/connections").await;
        for provider in listed["providers"].as_array().unwrap() {
            assert_eq!(provider["configured"], false);
            assert_eq!(provider["reason"], reason);
        }
        assert_eq!(
            w.json(&cookie, "/drive").await,
            json!({ "ok": true, "connected": false, "reason": reason, "files": [] })
        );
        assert_eq!(w.provider.calls(), 0);
        w.h.finish().await;
    }
}

#[tokio::test]
async fn a_rotated_refresh_token_replaces_the_stored_one() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    w.provider
        .answer("/g/token", 200, token("g-access-2", Some("g-refresh-2")));
    w.json(&cookie, "/drive").await;
    let sealed = w.sealed(&user, "google").await.unwrap();
    assert_eq!(w.open(&sealed, "google", &user), "g-refresh-2");
    // The cache follows the rotated row.
    w.json(&cookie, "/drive").await;
    assert_eq!(w.provider.seen("/g/token").len(), 2);
    w.h.finish().await;
}

#[tokio::test]
async fn a_disconnect_during_a_refresh_wins() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    w.provider.hold("/g/token");
    w.provider
        .answer("/g/token", 200, token("late", Some("rotated")));
    let (files, ()) = tokio::join!(w.json(&cookie, "/drive"), async {
        w.provider.arrived.notified().await;
        w.disconnect(&cookie, "google").await;
        w.provider.release.notify_one();
    });
    assert_eq!(files["reason"], "not_connected");
    assert!(w.provider.seen("/g/files").is_empty());
    assert!(w.sealed(&user, "google").await.is_none());
    w.h.finish().await;
}

#[tokio::test]
async fn a_token_that_no_longer_opens_asks_for_a_new_connection() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    let sealed = SealingKeys::new(Some(OTHER_KEY), None)
        .seal("lost", &format!("workspace:google:{user}"))
        .unwrap();
    sqlx::query(
        "insert into workspace_connections (user_id, provider, sealed) values ($1, 'google', $2)",
    )
    .bind(&user)
    .bind(sealed)
    .execute(&w.h.db.pool)
    .await
    .unwrap();
    let google = w.json(&cookie, "/connections").await["providers"][0].clone();
    assert_eq!(google["reason"], "reauth_required");
    assert_eq!(
        (&google["connected"], &google["stored"]),
        (&json!(false), &json!(true))
    );
    assert_eq!(w.json(&cookie, "/drive").await["reason"], "reauth_required");
    let reply = w.disconnect(&cookie, "google").await;
    assert_eq!(
        reply.json(),
        json!({ "ok": true, "removed": true, "revoked": false })
    );
    assert_eq!(w.provider.calls(), 0);
    w.h.finish().await;
}

#[tokio::test]
async fn a_failing_provider_is_a_502_without_its_words() {
    let w = world().await;
    let (cookie, _) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    let check = |reply: Reply| {
        assert_eq!(reply.status, StatusCode::BAD_GATEWAY);
        assert_eq!(reply.error_code(), "SOURCE_UNAVAILABLE");
        assert!(!reply.text().contains("leaky"));
    };
    w.provider
        .answer("/g/files", 500, json!({ "error": "leaky-provider-words" }));
    check(w.get(&cookie, "/drive").await);
    w.h.clock.advance(Duration::from_secs(3600));
    w.provider
        .answer("/g/token", 400, json!({ "error": "leaky-provider-words" }));
    check(w.get(&cookie, "/drive").await);
    // A provider that refuses to revoke does not keep the user connected.
    w.provider.answer("/g/revoke", 400, json!({}));
    let reply = w.disconnect(&cookie, "google").await;
    assert_eq!(
        reply.json(),
        json!({ "ok": true, "removed": true, "revoked": false })
    );
    w.h.finish().await;
}

#[tokio::test]
async fn a_slow_listing_is_abandoned_but_its_rotated_token_is_kept() {
    let w = world_with(&CLIENTS, Duration::from_millis(300)).await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    w.provider.hold("/g/token");
    w.provider
        .answer("/g/token", 200, token("late", Some("rotated")));
    let reply = w.get(&cookie, "/drive").await;
    assert_eq!(reply.status, StatusCode::BAD_GATEWAY);
    w.provider.release.notify_one();
    for _ in 0..200 {
        let sealed = w.sealed(&user, "google").await.unwrap();
        if w.open(&sealed, "google", &user) == "rotated" {
            w.h.finish().await;
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("the rotated token was lost");
}

#[tokio::test]
async fn deleting_the_account_revokes_its_connections() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    w.connect(&cookie, "microsoft").await;
    let reply =
        w.h.post(
            "/delete-account",
            &json!({ "password": PASSWORD }),
            &[("cookie", &cookie)],
        )
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(w.provider.seen("/g/revoke").len(), 1);
    assert!(w.sealed(&user, "google").await.is_none());
    assert!(w.sealed(&user, "microsoft").await.is_none());
    w.h.finish().await;
}

#[tokio::test]
async fn an_account_deleted_while_connecting_leaves_no_grant() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.provider.hold("/g/me");
    let (landed, ()) = tokio::join!(w.connect(&cookie, "google"), async {
        w.provider.arrived.notified().await;
        sqlx::query(r#"delete from "user" where id = $1"#)
            .bind(&user)
            .execute(&w.h.db.pool)
            .await
            .unwrap();
        w.provider.release.notify_one();
    });
    assert_eq!(landed, page("error=connection_failed"));
    assert_eq!(w.provider.seen("/g/revoke")[0].form["token"], "g-refresh");
    assert!(w.sealed(&user, "google").await.is_none());
    w.h.finish().await;
}

#[tokio::test]
async fn the_routes_are_guarded() {
    let w = world().await;
    let (cookie, user) = w.user("ada@example.com").await;
    w.connect(&cookie, "google").await;
    let post = |headers: Vec<(&'static str, String)>| {
        let w = &w;
        let cookie = cookie.clone();
        async move {
            let mut all = vec![("cookie", cookie.as_str())];
            all.extend(headers.iter().map(|(n, v)| (*n, v.as_str())));
            let path = "/api/workspace/disconnect/google";
            w.h.request(Method::POST, path, "", &all).await.status
        }
    };
    let foreign = vec![("origin", "https://evil.example".to_owned())];
    assert_eq!(post(foreign).await, StatusCode::FORBIDDEN);
    let cross = vec![("sec-fetch-site", "cross-site".to_owned())];
    assert_eq!(post(cross).await, StatusCode::FORBIDDEN);
    assert!(w.sealed(&user, "google").await.is_some());
    let unknown = w.disconnect(&cookie, "dropbox").await;
    assert_eq!(unknown.status, StatusCode::BAD_REQUEST);
    assert_eq!(unknown.error_code(), "UNKNOWN_PROVIDER");

    let scripted = [("cookie", &*cookie), ("sec-fetch-site", "cross-site")];
    let reply =
        w.h.request(Method::GET, "/api/workspace/drive", "", &scripted)
            .await;
    assert_eq!(reply.status, StatusCode::FORBIDDEN);

    let nobody = NoDatabase::new(&CLIENTS, functions(), |_| {});
    for (method, path) in [
        (Method::GET, "/connect/google"),
        (Method::GET, "/callback/google"),
        (Method::GET, "/connections"),
        (Method::POST, "/disconnect/google"),
        (Method::GET, "/drive"),
        (Method::GET, "/sharepoint"),
    ] {
        let path = format!("/api/workspace{path}");
        let signed_out = w.h.request(method.clone(), &path, "", &[]).await;
        assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{path}");
        let wrong = w.h.request(Method::PUT, &path, "", &[]).await;
        assert_eq!(wrong.status, StatusCode::METHOD_NOT_ALLOWED, "{path}");
        let down = nobody.request(method, &path, "", &[]).await;
        assert_eq!(down.status, StatusCode::SERVICE_UNAVAILABLE, "{path}");
    }
    let missing = w.get(&cookie, "/nope").await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_eq!(missing.json()["ok"], false);

    // The limit is per user and shared by the routes.
    let mut limited = None;
    for _ in 0..61 {
        let reply = w.get(&cookie, "/connections").await;
        if reply.status == StatusCode::TOO_MANY_REQUESTS {
            limited = Some(reply);
            break;
        }
    }
    assert!(limited.unwrap().headers.contains_key("retry-after"));
    w.h.finish().await;
}
