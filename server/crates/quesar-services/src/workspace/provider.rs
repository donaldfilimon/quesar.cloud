//! The providers' OAuth endpoints: authorize, code exchange, refresh and
//! revoke. A failure is a status, never a body: an error body can echo the
//! code or the secret just sent.

use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use quesar_auth::oauth::http;
use quesar_auth::oauth::pkce::Verifier;
use quesar_contract::connections::WorkspaceProvider;
use serde_json::Value;
use time::{Duration, OffsetDateTime};
use url::Url;

use super::{Secret, WorkspaceError, WorkspaceService};

/// What `encodeURIComponent` leaves alone.
const COMPONENT: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'!')
    .remove(b'~')
    .remove(b'*')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')');

/// An access token is treated as expired this long before it is.
const EXPIRY_SKEW: Duration = Duration::minutes(1);
const DEFAULT_LIFETIME: f64 = 3600.0;
/// Longer than any provider's; keeps the arithmetic in range.
const MAX_LIFETIME: f64 = 30.0 * 24.0 * 3600.0;

/// Where each provider is called.
#[derive(Debug, Clone)]
pub struct Endpoints {
    pub google_authorize: String,
    pub google_token: String,
    pub google_revoke: String,
    pub google_identity: String,
    pub google_files: String,
    pub microsoft_authorize: String,
    pub microsoft_token: String,
    pub microsoft_identity: String,
    pub microsoft_files: String,
}

impl Endpoints {
    pub(super) fn production(tenant: &str) -> Self {
        let tenant = utf8_percent_encode(tenant, COMPONENT);
        let microsoft = format!("https://login.microsoftonline.com/{tenant}/oauth2/v2.0");
        Self {
            google_authorize: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            google_token: "https://oauth2.googleapis.com/token".into(),
            google_revoke: "https://oauth2.googleapis.com/revoke".into(),
            google_identity: "https://www.googleapis.com/oauth2/v3/userinfo".into(),
            google_files: "https://www.googleapis.com/drive/v3/files".into(),
            microsoft_authorize: format!("{microsoft}/authorize"),
            microsoft_token: format!("{microsoft}/token"),
            microsoft_identity: "https://graph.microsoft.com/v1.0/me".into(),
            microsoft_files: "https://graph.microsoft.com/v1.0/me/drive/recent".into(),
        }
    }
}

pub fn slug(provider: WorkspaceProvider) -> &'static str {
    match provider {
        WorkspaceProvider::Google => "google",
        WorkspaceProvider::Microsoft => "microsoft",
    }
}

/// The provider a path names, matched exactly.
pub fn parse(name: &str) -> Option<WorkspaceProvider> {
    super::PROVIDERS.into_iter().find(|p| slug(*p) == name)
}

pub fn label(provider: WorkspaceProvider) -> &'static str {
    match provider {
        WorkspaceProvider::Google => "Google Drive",
        WorkspaceProvider::Microsoft => "SharePoint / OneDrive",
    }
}

/// Registered with the provider, and the same in the authorize request and
/// the code exchange.
pub fn redirect_uri(origin: &str, provider: WorkspaceProvider) -> String {
    format!("{origin}/api/workspace/callback/{}", slug(provider))
}

/// Read-only by design; pinned by a test.
fn scopes(provider: WorkspaceProvider) -> &'static str {
    match provider {
        WorkspaceProvider::Google => {
            "https://www.googleapis.com/auth/drive.metadata.readonly openid email"
        }
        WorkspaceProvider::Microsoft => "Files.Read.All User.Read offline_access",
    }
}

pub(super) struct Grant {
    pub access: Secret,
    /// Absent on refresh for providers that do not rotate.
    pub refresh: Option<Secret>,
    pub expires_at: OffsetDateTime,
    pub scope: Option<String>,
}

fn grant(body: &Value, now: OffsetDateTime) -> Option<Grant> {
    let text = |name: &str| body[name].as_str().filter(|text| !text.is_empty());
    let lifetime = body["expires_in"]
        .as_f64()
        .filter(|seconds| *seconds > 0.0)
        .unwrap_or(DEFAULT_LIFETIME)
        .min(MAX_LIFETIME);
    Some(Grant {
        access: Secret::new(text("access_token")?),
        refresh: text("refresh_token").map(Secret::new),
        expires_at: now + Duration::seconds_f64(lifetime) - EXPIRY_SKEW,
        scope: body["scope"].as_str().map(str::to_owned),
    })
}

impl WorkspaceService {
    pub(super) fn authorize_url(
        &self,
        provider: WorkspaceProvider,
        redirect_uri: &str,
        state: &str,
        challenge: &str,
    ) -> Option<String> {
        let endpoints = &self.config.endpoints;
        let mut url = Url::parse(match provider {
            WorkspaceProvider::Google => &endpoints.google_authorize,
            WorkspaceProvider::Microsoft => &endpoints.microsoft_authorize,
        })
        .ok()?;
        url.query_pairs_mut()
            .append_pair("client_id", &self.config.client(provider)?.id)
            .append_pair("redirect_uri", redirect_uri)
            .append_pair("response_type", "code")
            .append_pair("scope", scopes(provider))
            .append_pair("state", state)
            .append_pair("code_challenge", challenge)
            .append_pair("code_challenge_method", "S256");
        if provider == WorkspaceProvider::Google {
            // Google returns a refresh token only on the first consent unless
            // both of these are set.
            url.query_pairs_mut()
                .append_pair("access_type", "offline")
                .append_pair("prompt", "consent");
        }
        Some(url.into())
    }

    async fn token(
        &self,
        provider: WorkspaceProvider,
        fields: &[(&str, &str)],
    ) -> Result<Grant, WorkspaceError> {
        let client = self
            .config
            .client(provider)
            .ok_or(WorkspaceError::NotConnected)?;
        let endpoint = match provider {
            WorkspaceProvider::Google => &self.config.endpoints.google_token,
            WorkspaceProvider::Microsoft => &self.config.endpoints.microsoft_token,
        };
        let mut fields = fields.to_vec();
        fields.push(("client_id", &client.id));
        fields.push(("client_secret", client.secret.expose()));
        let failed = |error| WorkspaceError::Provider(provider, error);
        let body: Value = http::post_form(&self.http, endpoint, &fields, self.config.allow_http)
            .await
            .map_err(failed)?;
        grant(&body, self.now()).ok_or(failed(http::HttpError::Malformed))
    }

    pub(super) async fn exchange(
        &self,
        provider: WorkspaceProvider,
        code: &str,
        verifier: &Verifier,
        redirect_uri: &str,
    ) -> Result<Grant, WorkspaceError> {
        let fields = [
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", redirect_uri),
            ("code_verifier", verifier.expose()),
        ];
        self.token(provider, &fields).await
    }

    pub(super) async fn refresh(
        &self,
        provider: WorkspaceProvider,
        refresh_token: &str,
    ) -> Result<Grant, WorkspaceError> {
        let fields = [
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token),
        ];
        self.token(provider, &fields).await
    }

    /// Asks the provider to end the grant; whether it confirmed. Microsoft has
    /// no endpoint for this, so it is always false there and nothing is sent.
    pub(super) async fn revoke_grant(
        &self,
        provider: WorkspaceProvider,
        refresh_token: &str,
    ) -> bool {
        let (WorkspaceProvider::Google, Some(client)) = (provider, self.config.client(provider))
        else {
            return false;
        };
        let fields = [
            ("token", refresh_token),
            ("client_id", &client.id),
            ("client_secret", client.secret.expose()),
        ];
        let endpoint = &self.config.endpoints.google_revoke;
        http::post_form_status(&self.http, endpoint, &fields, self.config.allow_http)
            .await
            .is_ok()
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use time::macros::datetime;

    use super::*;

    /// Spelled out in full, so a wider scope cannot be added without this test saying so.
    #[test]
    fn scopes_are_exactly_these_read_only_ones() {
        let asked = super::super::PROVIDERS.map(|provider| (label(provider), scopes(provider)));
        let expected = [
            (
                "Google Drive",
                "https://www.googleapis.com/auth/drive.metadata.readonly openid email",
            ),
            (
                "SharePoint / OneDrive",
                "Files.Read.All User.Read offline_access",
            ),
        ];
        assert_eq!(asked, expected);
    }

    #[test]
    fn the_tenant_cannot_change_the_path() {
        let endpoints = Endpoints::production("a/../b?c");
        assert_eq!(
            endpoints.microsoft_token,
            "https://login.microsoftonline.com/a%2F..%2Fb%3Fc/oauth2/v2.0/token"
        );
    }

    #[test]
    fn only_the_exact_names_are_providers() {
        for name in ["", "Google", "google ", "apple", "__proto__"] {
            assert_eq!(parse(name), None);
        }
        assert_eq!(parse("google"), Some(WorkspaceProvider::Google));
    }

    #[test]
    fn a_grant_needs_an_access_token_and_a_sane_lifetime() {
        let now = datetime!(2026-12-24 12:00 UTC);
        assert!(grant(&json!({}), now).is_none());
        assert!(grant(&json!({ "access_token": "" }), now).is_none());
        for (given, minutes) in [
            (json!(600), 9),
            (json!("600"), 59),
            (json!(-5), 59),
            (json!(null), 59),
            (json!(1e300), 30 * 24 * 60 - 1),
        ] {
            let body = json!({ "access_token": "a", "refresh_token": "", "expires_in": given });
            let grant = grant(&body, now).unwrap();
            assert_eq!(grant.expires_at, now + Duration::minutes(minutes));
            assert!(grant.refresh.is_none());
        }
    }
}
