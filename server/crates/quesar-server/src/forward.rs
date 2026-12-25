//! `QUESAR_API=darkmind`: this server hosts the pages, and darkmind answers
//! `/api/*`: accounts, their data and the models.
//!
//! A request goes on as it came, except for what only this server may say: its
//! key and the visitor's address. An answer comes back as it is, streamed.

use std::net::{IpAddr, SocketAddr};
use std::time::Duration;

use axum::body::{Body, HttpBody};
use axum::extract::{ConnectInfo, Request};
use axum::http::header::{CONNECTION, EXPECT, HOST, HeaderName};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use quesar_services::rate_limit::{ProxyTrust, client_ip_from_headers};

use crate::api::ApiError;
use crate::config::ForwardTo;

const KEY: HeaderName = HeaderName::from_static("x-darkmind-key");
const REAL_IP: HeaderName = HeaderName::from_static("x-real-ip");
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
/// The longest silence allowed. A chat reply is held until its audit is
/// stored, so nothing arrives while the model writes.
const READ_TIMEOUT: Duration = Duration::from_secs(180);

/// These are about one connection, not about what goes through it.
const PER_CONNECTION: [&str; 8] = [
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
];

pub struct Forward {
    origin: String,
    key: HeaderValue,
    http: reqwest::Client,
    proxy_trust: ProxyTrust,
}

impl Forward {
    pub fn new(
        to: &ForwardTo,
        proxy_trust: ProxyTrust,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        let mut key = HeaderValue::from_str(&to.key)?;
        key.set_sensitive(true);
        let http = reqwest::Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .read_timeout(READ_TIMEOUT)
            // A redirect is for the visitor's browser, and the key goes to
            // darkmind only: never on to where a redirect or a proxy points.
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()?;
        Ok(Self {
            origin: to.origin.clone(),
            key,
            http,
            proxy_trust,
        })
    }

    pub async fn send(&self, request: Request) -> Response {
        let (head, body) = request.into_parts();
        let path = head.uri.path();
        let target = head.uri.path_and_query().map_or(path, |all| all.as_str());
        // Parsing resolves `..`, which could leave `/api` with the key attached.
        let Some(url) = url::Url::parse(&format!("{}{target}", self.origin))
            .ok()
            .filter(|url| url.path() == path)
        else {
            return ApiError::NotFound.into_response();
        };
        let peer = head
            .extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map(|ConnectInfo(address)| *address);
        let from = visitor(&head.headers, self.proxy_trust, peer);
        let mut headers = head.headers;
        remove_per_connection(&mut headers);
        remove_claims(&mut headers);
        headers.insert(KEY, self.key.clone());
        if let Some(from) = from.and_then(|ip| HeaderValue::from_str(&ip.to_string()).ok()) {
            headers.insert(REAL_IP, from);
        }
        let mut outgoing = self.http.request(head.method, url).headers(headers);
        if !body.is_end_stream() {
            outgoing = outgoing.body(reqwest::Body::wrap_stream(body.into_data_stream()));
        }
        match outgoing.send().await {
            Ok(answer) => {
                let (mut head, body) = axum::http::Response::from(answer).into_parts();
                remove_per_connection(&mut head.headers);
                // The proxy credential belongs only on the upstream request.
                // Never expose an accidentally reflected credential to a client.
                head.headers.remove(KEY);
                Response::from_parts(head, Body::new(body))
            }
            Err(error) => {
                // Without the URL: a query string can carry a sign-in code.
                tracing::error!(cause = %error.without_url(), "darkmind did not answer");
                ApiError::refused(
                    StatusCode::BAD_GATEWAY,
                    "UPSTREAM_UNAVAILABLE",
                    "This part of the site is not available right now. Try again in a minute.",
                )
                .into_response()
            }
        }
    }
}

/// The visitor's address, as this server's own rate limits would name it.
fn visitor(headers: &HeaderMap, trust: ProxyTrust, peer: Option<SocketAddr>) -> Option<IpAddr> {
    client_ip_from_headers(headers, trust, peer)
        .trim()
        .parse()
        .ok()
        .or_else(|| peer.map(|address| address.ip()))
        .map(|ip| ip.to_canonical())
}

fn remove_per_connection(headers: &mut HeaderMap) {
    let named: Vec<HeaderName> = headers
        .get_all(CONNECTION)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .filter_map(|name| name.trim().parse().ok())
        .collect();
    for name in named {
        headers.remove(name);
    }
    for name in PER_CONNECTION {
        headers.remove(name);
    }
}

/// Drops what a visitor may not say for themselves. The HTTP client names the
/// host, and this server has already answered `Expect`.
fn remove_claims(headers: &mut HeaderMap) {
    let claims: Vec<HeaderName> = headers
        .keys()
        .filter(|name| {
            let text = name.as_str();
            text.starts_with("x-forwarded-")
                || text.starts_with("x-darkmind-")
                || [
                    "x-real-ip",
                    "forwarded",
                    "cf-connecting-ip",
                    "true-client-ip",
                ]
                .contains(&text)
                || *name == HOST
                || *name == EXPECT
        })
        .cloned()
        .collect();
    for name in claims {
        headers.remove(name);
    }
}
