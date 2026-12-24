//! The single model interface (`src/lib/server/llm/`): xAI, Cloudflare AI
//! Gateway to Gemini, or our own models on darkmind, chosen by `LLM_PROVIDER`
//! or by whichever is configured.
//!
//! No provider configured is [`LlmError::NotConfigured`]; callers say so and
//! never invent a reply. Nothing here logs a key, a prompt or a response.
//!
//! One call may take several requests: with [`CompleteRequest::search`] the
//! model may ask for catalog searches before it answers. The timeout covers
//! all of them.

use std::time::Duration;

use quesar_auth::deletion::BoxFuture;
use quesar_contract::console::{ChatRole, ChatTurn, LlmStatus};
use serde_json::{Value, json};
use url::Url;

use crate::catalog::Catalog;
use crate::desk::catalog_hits;
use crate::text::{js_trim, utf16_len};

const XAI_URL: &str = "https://api.x.ai/v1/chat/completions";
const XAI_MODEL: &str = "grok-4.5";
const GEMINI_MODEL: &str = "gemini-3.7-flash";
/// The name darkmind's `hosted.json` sells its standard model under.
const DARKMIND_MODEL: &str = "abbey";
const NOT_CONFIGURED: &str = "No model provider is configured in this environment.";
pub const TIMEOUT: Duration = Duration::from_secs(30);
/// Our own machines write more slowly, and may first queue a request for 30 s.
const DARKMIND_TIMEOUT: Duration = Duration::from_secs(90);
const RESPONSE_MAX: usize = 256 * 1024;
/// Requests per call: two rounds of searches, then the answer.
const MAX_STEPS: usize = 3;
const MAX_QUERY: usize = 400;

pub struct CompleteRequest {
    pub system: String,
    pub turns: Vec<ChatTurn>,
    /// `None` takes the provider's default.
    pub max_tokens: Option<u32>,
    /// Offers the `searchCatalog` tool over this catalog.
    pub search: Option<&'static Catalog>,
}

#[derive(Clone)]
pub struct Completion {
    pub provider: &'static str,
    pub model: &'static str,
    pub text: String,
    /// As the provider reported them; `None` when it did not.
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LlmError {
    NotConfigured,
    /// The provider failed. The text is ours, never the provider's.
    Provider(String),
}

impl std::fmt::Display for LlmError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::NotConfigured => NOT_CONFIGURED,
            Self::Provider(message) => message,
        })
    }
}

impl std::error::Error for LlmError {}

pub trait LlmClient: Send + Sync {
    fn status(&self) -> LlmStatus;
    fn complete(&self, request: CompleteRequest) -> BoxFuture<'_, Result<Completion, LlmError>>;
}

enum Kind {
    Xai,
    Gemini { gateway_id: String },
    Darkmind,
}

struct Provider {
    kind: Kind,
    url: String,
    key: String,
}

impl Provider {
    fn name(&self) -> &'static str {
        match self.kind {
            Kind::Xai => "xai",
            Kind::Gemini { .. } => "gemini",
            Kind::Darkmind => "darkmind",
        }
    }

    fn model(&self) -> &'static str {
        match self.kind {
            Kind::Xai => XAI_MODEL,
            Kind::Gemini { .. } => GEMINI_MODEL,
            Kind::Darkmind => DARKMIND_MODEL,
        }
    }
}

/// Only the Cloudflare AI REST chat-completions endpoint is accepted.
fn gateway_url(raw: &str) -> Option<String> {
    let url = Url::parse(raw).ok()?;
    let account = url
        .path()
        .strip_prefix("/client/v4/accounts/")?
        .strip_suffix("/ai/v1/chat/completions")?;
    let valid = url.scheme() == "https"
        && url.host_str() == Some("api.cloudflare.com")
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && !account.is_empty()
        && !account.contains('/')
        && url.query().is_none()
        && url.fragment().is_none();
    valid.then(|| url.to_string())
}

/// The origin of darkmind's API, without a trailing slash. What visitors write
/// crosses a network only over https; plain http is for the same machine.
pub fn darkmind_origin(raw: &str) -> Option<String> {
    let url = Url::parse(raw).ok()?;
    let local = matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"));
    let valid = (url.scheme() == "https" || (url.scheme() == "http" && local))
        && url.username().is_empty()
        && url.password().is_none()
        && url.path() == "/"
        && url.query().is_none()
        && url.fragment().is_none();
    valid.then(|| url.as_str().trim_end_matches('/').to_owned())
}

fn darkmind_url(raw: &str) -> Option<String> {
    darkmind_origin(raw).map(|origin| format!("{origin}/v1/chat/completions"))
}

/// The production client.
pub struct HttpLlm {
    provider: Option<Provider>,
    http: reqwest::Client,
    timeout: Duration,
}

impl std::fmt::Debug for HttpLlm {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("HttpLlm")
            .field("provider", &self.provider.as_ref().map(Provider::name))
            .finish_non_exhaustive()
    }
}

impl HttpLlm {
    /// `lookup` returns trimmed values, a blank one as `None`. A pinned
    /// provider that is not configured gives none; an unknown pin is ignored.
    pub fn from_lookup<'a>(
        lookup: impl Fn(&str) -> Option<&'a str>,
        http: reqwest::Client,
    ) -> Self {
        let xai = || {
            lookup("XAI_API_KEY").map(|key| Provider {
                kind: Kind::Xai,
                url: XAI_URL.to_owned(),
                key: key.to_owned(),
            })
        };
        let gemini = || {
            Some(Provider {
                url: gateway_url(lookup("CLOUDFLARE_AI_GATEWAY_URL")?)?,
                key: lookup("CLOUDFLARE_AI_GATEWAY_TOKEN")?.to_owned(),
                kind: Kind::Gemini {
                    gateway_id: lookup("CLOUDFLARE_AI_GATEWAY_ID")?.to_owned(),
                },
            })
        };
        let darkmind = || {
            Some(Provider {
                kind: Kind::Darkmind,
                url: darkmind_url(lookup("DARKMIND_URL")?)?,
                key: lookup("DARKMIND_KEY")?.to_owned(),
            })
        };
        let pin = lookup("LLM_PROVIDER").map(str::to_lowercase);
        let provider = match pin.as_deref() {
            Some("xai") => xai(),
            Some("gemini") => gemini(),
            Some("darkmind") => darkmind(),
            _ => xai().or_else(gemini).or_else(darkmind),
        };
        let timeout = match &provider {
            Some(provider) if matches!(provider.kind, Kind::Darkmind) => DARKMIND_TIMEOUT,
            _ => TIMEOUT,
        };
        Self {
            provider,
            http,
            timeout,
        }
    }

    /// Points the configured provider at another endpoint, for a test's mock.
    #[must_use]
    pub fn aimed_at(mut self, url: &str, timeout: Duration) -> Self {
        if let Some(provider) = &mut self.provider {
            provider.url = url.to_owned();
        }
        self.timeout = timeout;
        self
    }

    async fn post(&self, provider: &Provider, body: &Value) -> Result<Value, LlmError> {
        let failed = |_| LlmError::Provider("The model request failed.".to_owned());
        let mut request = self
            .http
            .post(&provider.url)
            .bearer_auth(&provider.key)
            .header("content-type", "application/json")
            .body(body.to_string());
        if let Kind::Gemini { gateway_id } = &provider.kind {
            request = request
                .header("cf-aig-gateway-id", gateway_id)
                // The only content log is our own encrypted audit store.
                .header("cf-aig-collect-log-payload", "false")
                .header("cf-aig-skip-cache", "true")
                .header("cf-aig-request-timeout", "25000")
                .header("cf-aig-max-attempts", "2");
        }
        let mut response = request.send().await.map_err(failed)?;
        if !response.status().is_success() {
            let status = response.status().as_u16();
            let who = match provider.kind {
                Kind::Xai | Kind::Darkmind => "Model",
                Kind::Gemini { .. } => "Gateway",
            };
            return Err(LlmError::Provider(format!("{who} error {status}")));
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(failed)? {
            if bytes.len() + chunk.len() > RESPONSE_MAX {
                return Err(LlmError::Provider(
                    "The model's response was too large.".to_owned(),
                ));
            }
            bytes.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&bytes)
            .map_err(|_| LlmError::Provider("The model's response was not JSON.".to_owned()))
    }

    async fn run(&self, request: CompleteRequest) -> Result<Completion, LlmError> {
        let provider = self.provider.as_ref().ok_or(LlmError::NotConfigured)?;
        // Our own models can't call tools, so the search is done for them.
        let own = matches!(provider.kind, Kind::Darkmind);
        let mut system = request.system;
        if let (true, Some(catalog)) = (own, request.search) {
            system.push_str(&found_for(catalog, &request.turns));
        }
        let mut messages = vec![json!({ "role": "system", "content": system })];
        messages.extend(request.turns.iter().map(|turn| json!(turn)));
        let (model, default_tokens) = match provider.kind {
            Kind::Xai => (XAI_MODEL.to_owned(), 400),
            Kind::Gemini { .. } => (format!("google/{GEMINI_MODEL}"), 900),
            Kind::Darkmind => (DARKMIND_MODEL.to_owned(), 400),
        };
        let mut usage = (Some(0), Some(0));
        for step in 1..=MAX_STEPS {
            let mut body = json!({
                "model": model,
                "max_tokens": request.max_tokens.unwrap_or(default_tokens),
                "temperature": 0.4,
                "messages": messages,
            });
            if request.search.is_some() && !own {
                body["tools"] = json!([search_tool()]);
                // The last request must answer, not search again.
                body["tool_choice"] = json!(if step == MAX_STEPS { "none" } else { "auto" });
            }
            let data = self.post(provider, &body).await?;
            let count = |name: &str| data["usage"][name].as_i64();
            usage = (
                add(usage.0, count("prompt_tokens")),
                add(usage.1, count("completion_tokens")),
            );
            let message = &data["choices"][0]["message"];
            let calls = message["tool_calls"].as_array().filter(|c| !c.is_empty());
            if let (Some(catalog), Some(calls), true) = (request.search, calls, step < MAX_STEPS) {
                messages.push(json!({
                    "role": "assistant",
                    "content": message["content"],
                    "tool_calls": calls,
                }));
                messages.extend(calls.iter().map(|call| {
                    json!({
                        "role": "tool",
                        "tool_call_id": call["id"],
                        "content": run_tool(catalog, call).to_string(),
                    })
                }));
                continue;
            }
            let text = js_trim(message["content"].as_str().unwrap_or_default());
            if text.is_empty() {
                break;
            }
            return Ok(Completion {
                provider: provider.name(),
                model: provider.model(),
                text: text.to_owned(),
                input_tokens: usage.0,
                output_tokens: usage.1,
            });
        }
        Err(LlmError::Provider("The model returned no text.".to_owned()))
    }
}

/// Unknown stays unknown: a step without a count makes the total unknown.
fn add(total: Option<i64>, step: Option<i64>) -> Option<i64> {
    total?.checked_add(step?)
}

fn search_tool() -> Value {
    json!({
        "type": "function",
        "function": {
            "name": "searchCatalog",
            "description": "Search the on-site architecture catalog with lexical overlap. Prefer this before claiming product facts.",
            "parameters": {
                "type": "object",
                "properties": { "query": { "type": "string", "minLength": 1, "maxLength": MAX_QUERY } },
                "required": ["query"],
                "additionalProperties": false,
            },
        },
    })
}

/// Catalog entries about the newest question, for a model that can't search.
fn found_for(catalog: &'static Catalog, turns: &[ChatTurn]) -> String {
    let asked = turns.iter().rfind(|turn| turn.role == ChatRole::User);
    let query: String = asked.map_or(String::new(), |turn| {
        js_trim(&turn.content).chars().take(MAX_QUERY).collect()
    });
    let lines: String = catalog_hits(catalog, &query)
        .iter()
        .filter(|hit| hit.score > 0.0)
        .map(|hit| format!("\n- {} ({}): {}", hit.title, hit.href, hit.excerpt))
        .collect();
    if lines.is_empty() {
        return lines;
    }
    format!("\n\nFrom the site's catalog, about the newest question:{lines}")
}

/// The one registered tool. Arguments come from the model, so they are checked.
fn run_tool(catalog: &'static Catalog, call: &Value) -> Value {
    if call["function"]["name"] != "searchCatalog" {
        return json!({ "error": "Unknown tool." });
    }
    let arguments: Value = call["function"]["arguments"]
        .as_str()
        .and_then(|text| serde_json::from_str(text).ok())
        .unwrap_or_default();
    match arguments["query"].as_str().map(js_trim) {
        Some(query) if !query.is_empty() && utf16_len(query) <= MAX_QUERY => {
            json!({ "hits": catalog_hits(catalog, query) })
        }
        _ => json!({ "error": "Send a query of 1 to 400 characters." }),
    }
}

impl LlmClient for HttpLlm {
    fn status(&self) -> LlmStatus {
        LlmStatus {
            configured: self.provider.is_some(),
            provider: self.provider.as_ref().map(Provider::name),
            model: self.provider.as_ref().map(Provider::model),
        }
    }

    fn complete(&self, request: CompleteRequest) -> BoxFuture<'_, Result<Completion, LlmError>> {
        Box::pin(async move {
            tokio::time::timeout(self.timeout, self.run(request))
                .await
                .unwrap_or_else(|_| {
                    Err(LlmError::Provider(
                        "The model request timed out.".to_owned(),
                    ))
                })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_cloudflare_chat_endpoint_is_a_gateway() {
        let good = "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions";
        assert_eq!(gateway_url(good).as_deref(), Some(good));
        for bad in [
            "not a url",
            "http://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions",
            "https://evil.example/client/v4/accounts/abc/ai/v1/chat/completions",
            "https://api.cloudflare.com:8443/client/v4/accounts/abc/ai/v1/chat/completions",
            "https://api.cloudflare.com/client/v4/accounts//ai/v1/chat/completions",
            "https://api.cloudflare.com/client/v4/accounts/a/b/ai/v1/chat/completions",
            "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions?x=1",
            "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions#x",
        ] {
            assert_eq!(gateway_url(bad), None, "{bad}");
        }
    }

    #[test]
    fn darkmind_is_reached_over_https_or_on_this_machine() {
        for (raw, url) in [
            (
                "http://127.0.0.1:4242",
                "http://127.0.0.1:4242/v1/chat/completions",
            ),
            (
                "https://api.example.com/",
                "https://api.example.com/v1/chat/completions",
            ),
        ] {
            assert_eq!(darkmind_url(raw).as_deref(), Some(url));
        }
        for bad in [
            "not a url",
            "http://10.0.0.5:4242",
            "http://api.example.com",
            "https://user:pass@api.example.com",
            "https://api.example.com/v1",
            "https://api.example.com/?x=1",
        ] {
            assert_eq!(darkmind_url(bad), None, "{bad}");
        }
    }

    #[test]
    fn provider_selection_follows_the_pin_then_what_is_configured() {
        let pick = |pairs: &'static [(&'static str, &'static str)]| {
            let look = |name: &str| pairs.iter().find(|(k, _)| *k == name).map(|(_, v)| *v);
            HttpLlm::from_lookup(look, reqwest::Client::new())
                .status()
                .provider
        };
        const URL: (&str, &str) = (
            "CLOUDFLARE_AI_GATEWAY_URL",
            "https://api.cloudflare.com/client/v4/accounts/abc/ai/v1/chat/completions",
        );
        const TOKEN: (&str, &str) = ("CLOUDFLARE_AI_GATEWAY_TOKEN", "t");
        const ID: (&str, &str) = ("CLOUDFLARE_AI_GATEWAY_ID", "i");
        const XAI: (&str, &str) = ("XAI_API_KEY", "k");
        assert_eq!(pick(&[]), None);
        assert_eq!(pick(&[XAI, URL, TOKEN, ID]), Some("xai"));
        assert_eq!(pick(&[URL, TOKEN, ID]), Some("gemini"));
        assert_eq!(pick(&[URL, TOKEN]), None);
        assert_eq!(
            pick(&[("LLM_PROVIDER", "Gemini"), XAI, URL, TOKEN, ID]),
            Some("gemini")
        );
        assert_eq!(pick(&[("LLM_PROVIDER", "gemini"), XAI]), None);
        assert_eq!(pick(&[("LLM_PROVIDER", "other"), XAI]), Some("xai"));
        const HERE: (&str, &str) = ("DARKMIND_URL", "http://127.0.0.1:4242");
        const OURS: (&str, &str) = ("DARKMIND_KEY", "dh-1");
        assert_eq!(pick(&[HERE, OURS]), Some("darkmind"));
        assert_eq!(pick(&[HERE]), None);
        assert_eq!(pick(&[HERE, OURS, XAI]), Some("xai"));
        assert_eq!(
            pick(&[("LLM_PROVIDER", "darkmind"), HERE, OURS, XAI]),
            Some("darkmind")
        );
    }
}
