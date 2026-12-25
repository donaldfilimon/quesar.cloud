//! `QUESAR_API=darkmind`, against a stand-in darkmind on a real socket.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::ConnectInfo;
use axum::http::header::{CONTENT_TYPE, LOCATION, SET_COOKIE};
use axum::http::{HeaderMap, Method, Request, StatusCode};
use axum::response::{IntoResponse, Response};
use http_body_util::BodyExt;
use http_body_util::channel::Channel;
use quesar_server::config::Environment;
use quesar_server::forward::Forward;
use quesar_server::{Config, forwarding_router};
use tower::ServiceExt;

#[derive(Debug, Clone)]
struct Seen {
    method: Method,
    target: String,
    headers: HeaderMap,
    body: Bytes,
}

type Log = Arc<Mutex<Vec<Seen>>>;

/// Records what arrives and answers by path.
async fn darkmind() -> (SocketAddr, Log) {
    let log = Log::default();
    let seen = Arc::clone(&log);
    let app = Router::new().fallback(async move |request: Request<Body>| {
        let (head, body) = request.into_parts();
        let body = body.collect().await.unwrap().to_bytes();
        seen.lock().unwrap().push(Seen {
            method: head.method,
            target: head.uri.to_string(),
            headers: head.headers,
            body,
        });
        answer(head.uri.path())
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    (address, log)
}

fn answer(path: &str) -> Response {
    match path {
        "/api/auth/sign-in" => {
            let mut response = "{}".into_response();
            for cookie in ["a=1; Secure", "b=2; Secure"] {
                response
                    .headers_mut()
                    .append(SET_COOKIE, cookie.parse().unwrap());
            }
            response
                .headers_mut()
                .insert("x-darkmind-key", "dh-ours".parse().unwrap());
            response
        }
        "/api/auth/callback/google" => {
            (StatusCode::FOUND, [(LOCATION, "/dashboard")]).into_response()
        }
        "/api/limited" => (StatusCode::TOO_MANY_REQUESTS, "slow down").into_response(),
        "/api/readiness" => (StatusCode::SERVICE_UNAVAILABLE, "not yet").into_response(),
        "/api/chat" => {
            let (mut sender, channel) = Channel::<Bytes>::new(1);
            tokio::spawn(async move {
                sender.send_data("first".into()).await.unwrap();
                // The stream then stays open for good.
                std::future::pending::<()>().await;
            });
            Body::new(channel).into_response()
        }
        _ => "ok".into_response(),
    }
}

fn site(address: SocketAddr, extra: &[(&str, &str)]) -> (Router, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("index.html"), "<h1>home</h1>").unwrap();
    let url = format!("http://{address}");
    let mut pairs = vec![
        ("QUESAR_API", "darkmind"),
        ("DARKMIND_URL", url.as_str()),
        ("DARKMIND_KEY", "dh-ours"),
        ("QUESAR_SITE_DIR", dir.path().to_str().unwrap()),
        // Production without a database or a sealing key: neither is needed.
        ("QUESAR_ENV", "production"),
    ];
    pairs.extend_from_slice(extra);
    let config = Config::from_env(Environment::from_pairs(pairs)).unwrap();
    let forward = Forward::new(config.forward.as_ref().unwrap(), config.proxy_trust).unwrap();
    (forwarding_router(&config, forward), dir)
}

fn from_peer(mut request: Request<Body>) -> Request<Body> {
    let peer: SocketAddr = "203.0.113.9:5000".parse().unwrap();
    request.extensions_mut().insert(ConnectInfo(peer));
    request
}

fn get(path: &str) -> Request<Body> {
    from_peer(Request::get(path).body(Body::empty()).unwrap())
}

async fn text(response: Response) -> String {
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    String::from_utf8(bytes.to_vec()).unwrap()
}

#[tokio::test]
async fn a_request_goes_on_unchanged_but_for_the_key_the_host_and_the_address() {
    let (address, log) = darkmind().await;
    let (app, _dir) = site(address, &[]);
    let request = Request::post("/api/fn/saveNote?x=1&y=%20")
        .header("host", "quesar.cloud")
        .header("origin", "https://quesar.cloud")
        .header("cookie", "__Host-quesar.session=abc")
        .header("sec-fetch-site", "same-origin")
        .header("content-type", "application/json")
        // What a visitor may not say for themselves.
        .header("x-darkmind-key", "dh-guess")
        .header("x-real-ip", "198.51.100.1")
        .header("x-forwarded-for", "198.51.100.2")
        .header("x-forwarded-host", "evil.example")
        .header("cf-connecting-ip", "198.51.100.3")
        .header("connection", "x-private")
        .header("x-private", "1")
        .body(Body::from(r#"{"a":1}"#))
        .unwrap();
    let response = app.oneshot(from_peer(request)).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let seen = log.lock().unwrap().remove(0);
    assert_eq!(seen.method, Method::POST);
    assert_eq!(seen.target, "/api/fn/saveNote?x=1&y=%20");
    assert_eq!(seen.body, r#"{"a":1}"#);
    let all = |name: &str| {
        seen.headers
            .get_all(name)
            .iter()
            .map(|value| value.to_str().unwrap().to_owned())
            .collect::<Vec<_>>()
    };
    assert_eq!(all("host"), [address.to_string()]);
    assert_eq!(all("origin"), ["https://quesar.cloud"]);
    assert_eq!(all("cookie"), ["__Host-quesar.session=abc"]);
    assert_eq!(all("sec-fetch-site"), ["same-origin"]);
    assert_eq!(all("content-type"), ["application/json"]);
    assert_eq!(all("x-darkmind-key"), ["dh-ours"]);
    assert_eq!(all("x-real-ip"), ["203.0.113.9"]);
    for gone in [
        "x-forwarded-for",
        "x-forwarded-host",
        "cf-connecting-ip",
        "x-private",
    ] {
        assert!(all(gone).is_empty(), "{gone}");
    }
}

#[tokio::test]
async fn the_address_comes_from_the_trusted_proxy_and_is_one_plain_address() {
    let (address, log) = darkmind().await;
    let (app, _dir) = site(address, &[("TRUSTED_PROXY", "x-real-ip")]);
    for (said, sent) in [
        ("198.51.100.7", "198.51.100.7"),
        ("::ffff:198.51.100.7", "198.51.100.7"),
        ("not an address", "203.0.113.9"),
    ] {
        let mut request = get("/api/ping");
        request
            .headers_mut()
            .insert("x-real-ip", said.parse().unwrap());
        app.clone().oneshot(request).await.unwrap();
        let seen = log.lock().unwrap().remove(0);
        assert_eq!(seen.headers["x-real-ip"], sent);
    }
}

#[tokio::test]
async fn answers_come_back_as_they_are() {
    let (address, _log) = darkmind().await;
    let (app, _dir) = site(address, &[]);
    let send = |path: &'static str| app.clone().oneshot(get(path));

    let signed_in = send("/api/auth/sign-in").await.unwrap();
    let cookies: Vec<_> = signed_in.headers().get_all(SET_COOKIE).iter().collect();
    assert_eq!(cookies, ["a=1; Secure", "b=2; Secure"]);
    assert!(!signed_in.headers().contains_key("x-darkmind-key"));

    // The browser follows this one, not the server.
    let callback = send("/api/auth/callback/google?code=c").await.unwrap();
    assert_eq!(callback.status(), StatusCode::FOUND);
    assert_eq!(callback.headers()[LOCATION], "/dashboard");

    let limited = send("/api/limited").await.unwrap();
    assert_eq!(limited.status(), StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(text(limited).await, "slow down");

    let readiness = send("/api/readiness").await.unwrap();
    assert_eq!(readiness.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(text(readiness).await, "not yet");
}

#[tokio::test]
async fn a_reply_is_streamed_as_it_arrives() {
    let (address, _log) = darkmind().await;
    let (app, _dir) = site(address, &[]);
    let mut response = app.oneshot(get("/api/chat")).await.unwrap();
    // The stand-in never ends this reply, so waiting for all of it would hang.
    let first = response.body_mut().frame().await.unwrap().unwrap();
    assert_eq!(first.into_data().unwrap(), "first");
}

#[tokio::test]
async fn pages_are_served_here_and_the_key_never_leaves_api() {
    let (address, log) = darkmind().await;
    let (app, _dir) = site(address, &[]);
    let home = app.clone().oneshot(get("/")).await.unwrap();
    assert_eq!(home.status(), StatusCode::OK);
    assert!(
        home.headers()
            .contains_key("content-security-policy-report-only")
    );
    assert_eq!(text(home).await, "<h1>home</h1>");
    for path in [
        "/api/../v1/chat/completions",
        "/api/%2e%2e/v1/chat/completions",
        "/api/x/..",
    ] {
        let refused = app.clone().oneshot(get(path)).await.unwrap();
        assert_eq!(refused.status(), StatusCode::NOT_FOUND, "{path}");
    }
    assert!(log.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_darkmind_that_is_down_is_a_502_in_the_sites_own_form() {
    // Bound and dropped, so nothing listens there.
    let address = std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();
    let (app, _dir) = site(address, &[]);
    let response = app.oneshot(get("/api/auth/session")).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(response.headers()[CONTENT_TYPE], "application/json");
    let body: serde_json::Value = serde_json::from_str(&text(response).await).unwrap();
    assert_eq!(body["ok"], false);
    assert_eq!(body["error"]["code"], "UPSTREAM_UNAVAILABLE");
}
