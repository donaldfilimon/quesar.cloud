//! The HTTP model client against a local mock provider.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use quesar_contract::console::{ChatRole, ChatTurn};
use quesar_services::catalog::Catalog;
use quesar_services::llm::{CompleteRequest, HttpLlm, LlmClient, LlmError};
use serde_json::{Value, json};

const GATEWAY: &str = "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions";

type Seen = Arc<Mutex<Vec<(HeaderMap, Value)>>>;
type Answer = Arc<dyn Fn(usize) -> Response + Send + Sync>;

async fn answer(
    State((seen, answer)): State<(Seen, Answer)>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    let n = {
        let mut seen = seen.lock().unwrap();
        seen.push((headers, body));
        seen.len()
    };
    answer(n)
}

/// Starts a provider and returns a client aimed at it.
async fn provider(
    env: &'static [(&'static str, &'static str)],
    reply: impl Fn(usize) -> Response + Send + Sync + 'static,
) -> (HttpLlm, Seen) {
    let seen = Seen::default();
    let app = Router::new()
        .route("/", post(answer))
        .with_state((seen.clone(), Arc::new(reply) as Answer));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let look = |name: &str| env.iter().find(|(k, _)| *k == name).map(|(_, v)| *v);
    let http = reqwest::Client::builder().no_proxy().build().unwrap();
    let llm = HttpLlm::from_lookup(look, http).aimed_at(&url, Duration::from_secs(5));
    (llm, seen)
}

const XAI: &[(&str, &str)] = &[("XAI_API_KEY", "xai-secret")];

fn request(search: bool) -> CompleteRequest {
    CompleteRequest {
        system: "S".into(),
        turns: vec![ChatTurn {
            role: ChatRole::User,
            content: "Q".into(),
        }],
        max_tokens: None,
        search: search.then(|| Catalog::embedded().unwrap()),
    }
}

fn says(text: &str) -> Response {
    Json(json!({
        "choices": [{ "message": { "role": "assistant", "content": text } }],
        "usage": { "prompt_tokens": 5, "completion_tokens": 2 },
    }))
    .into_response()
}

fn error(result: Result<quesar_services::llm::Completion, LlmError>) -> String {
    match result {
        Ok(_) => panic!("expected a failure"),
        Err(error) => error.to_string(),
    }
}

#[tokio::test]
async fn xai_gets_the_turns_and_reports_usage() {
    let (llm, seen) = provider(XAI, |_| says("  hello \n")).await;
    let done = llm.complete(request(false)).await.unwrap();
    assert_eq!((done.provider, done.text.as_str()), ("xai", "hello"));
    assert_eq!((done.input_tokens, done.output_tokens), (Some(5), Some(2)));
    let (headers, body) = seen.lock().unwrap()[0].clone();
    assert_eq!(headers["authorization"], "Bearer xai-secret");
    assert_eq!(
        body,
        json!({
            "model": "grok-4.5", "max_tokens": 400, "temperature": 0.4,
            "messages": [
                { "role": "system", "content": "S" },
                { "role": "user", "content": "Q" },
            ],
        })
    );
    assert!(!format!("{llm:?}").contains("secret"));
}

#[tokio::test]
async fn the_gateway_keeps_no_payload_log() {
    const ENV: &[(&str, &str)] = &[
        ("CLOUDFLARE_AI_GATEWAY_URL", GATEWAY),
        ("CLOUDFLARE_AI_GATEWAY_TOKEN", "t"),
        ("CLOUDFLARE_AI_GATEWAY_ID", "gw"),
    ];
    let (llm, seen) = provider(ENV, |_| says("ok")).await;
    assert_eq!(
        llm.complete(request(false)).await.unwrap().provider,
        "gemini"
    );
    let (headers, body) = seen.lock().unwrap()[0].clone();
    assert_eq!(body["model"], "google/gemini-3.7-flash");
    assert_eq!(body["max_tokens"], 900);
    assert_eq!(headers["cf-aig-gateway-id"], "gw");
    assert_eq!(headers["cf-aig-collect-log-payload"], "false");
    assert_eq!(headers["cf-aig-skip-cache"], "true");
}

#[tokio::test]
async fn our_own_models_get_the_catalog_without_calling_a_tool() {
    const ENV: &[(&str, &str)] = &[
        ("DARKMIND_URL", "http://127.0.0.1:4242"),
        ("DARKMIND_KEY", "dh-secret"),
    ];
    let (llm, seen) = provider(ENV, |_| says("ok")).await;
    let mut asked = request(true);
    asked.turns[0].content = "What is semantic routing?".into();
    let done = llm.complete(asked).await.unwrap();
    assert_eq!((done.provider, done.model), ("darkmind", "abbey"));
    let (headers, body) = seen.lock().unwrap()[0].clone();
    assert_eq!(headers["authorization"], "Bearer dh-secret");
    assert_eq!(body["model"], "abbey");
    assert!(body.get("tools").is_none() && body.get("tool_choice").is_none());
    let system = body["messages"][0]["content"].as_str().unwrap();
    assert!(
        system.starts_with("S\n\nFrom the site's catalog"),
        "{system}"
    );
    assert!(system.contains("/architecture?node="), "{system}");
    // Without a search nothing is added.
    llm.complete(request(false)).await.unwrap();
    assert_eq!(seen.lock().unwrap()[1].1["messages"][0]["content"], "S");
}

#[tokio::test]
async fn a_catalog_search_runs_here_and_its_result_goes_back() {
    let (llm, seen) = provider(XAI, |n| match n {
        1 => Json(json!({
            "choices": [{ "message": { "content": null, "tool_calls": [
                { "id": "c1", "type": "function",
                  "function": { "name": "searchCatalog", "arguments": "{\"query\":\"semantic routing\"}" } },
                { "id": "c2", "type": "function",
                  "function": { "name": "deleteEverything", "arguments": "{}" } },
                { "id": "c3", "type": "function",
                  "function": { "name": "searchCatalog", "arguments": "not json" } },
            ] } }],
            "usage": { "prompt_tokens": 5, "completion_tokens": 2 },
        }))
        .into_response(),
        _ => says("found"),
    })
    .await;
    let done = llm.complete(request(true)).await.unwrap();
    assert_eq!(done.text, "found");
    assert_eq!((done.input_tokens, done.output_tokens), (Some(10), Some(4)));
    let seen = seen.lock().unwrap();
    assert_eq!(seen[0].1["tools"][0]["function"]["name"], "searchCatalog");
    let sent = seen[1].1["messages"].as_array().unwrap();
    assert_eq!(sent.len(), 6);
    assert_eq!(sent[3]["tool_call_id"], "c1");
    assert!(
        sent[3]["content"]
            .as_str()
            .unwrap()
            .contains("/architecture?node=")
    );
    assert!(
        sent[4]["content"]
            .as_str()
            .unwrap()
            .contains("Unknown tool")
    );
    assert!(sent[5]["content"].as_str().unwrap().contains("error"));
}

#[tokio::test]
async fn a_model_that_only_searches_is_stopped_after_three_requests() {
    let (llm, seen) = provider(XAI, |_| {
        Json(json!({ "choices": [{ "message": { "tool_calls": [
            { "id": "c", "function": { "name": "searchCatalog", "arguments": "{\"query\":\"abi\"}" } },
        ] } }] }))
        .into_response()
    })
    .await;
    assert_eq!(
        error(llm.complete(request(true)).await),
        "The model returned no text."
    );
    let seen = seen.lock().unwrap();
    assert_eq!(seen.len(), 3);
    assert_eq!(seen[2].1["tool_choice"], "none");
}

#[tokio::test]
async fn failures_carry_no_provider_text() {
    let (llm, _) = provider(XAI, |_| {
        (StatusCode::UNAUTHORIZED, "bad key xai-secret").into_response()
    })
    .await;
    assert_eq!(error(llm.complete(request(false)).await), "Model error 401");

    let (llm, _) = provider(XAI, |_| "not json".into_response()).await;
    assert_eq!(
        error(llm.complete(request(false)).await),
        "The model's response was not JSON."
    );

    let (llm, _) = provider(XAI, |_| says(&"x".repeat(300 * 1024))).await;
    assert_eq!(
        error(llm.complete(request(false)).await),
        "The model's response was too large."
    );
}

#[tokio::test]
async fn a_slow_provider_times_out_and_none_is_not_configured() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    let look = |name: &str| (name == "XAI_API_KEY").then_some("k");
    let http = reqwest::Client::builder().no_proxy().build().unwrap();
    let llm = HttpLlm::from_lookup(look, http.clone()).aimed_at(&url, Duration::from_millis(100));
    assert_eq!(
        error(llm.complete(request(false)).await),
        "The model request timed out."
    );

    let none = HttpLlm::from_lookup(|_| None, http);
    assert!(!none.status().configured);
    assert!(matches!(
        none.complete(request(false)).await,
        Err(LlmError::NotConfigured)
    ));
}
