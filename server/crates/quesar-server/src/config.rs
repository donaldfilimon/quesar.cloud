//! Runtime configuration, read once from the environment.
//!
//! The variable table lives in `AGENTS.md`. A blank value means unset, as in
//! the TypeScript server this replaces.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;

use quesar_services::llm::darkmind_origin;
use quesar_services::rate_limit::ProxyTrust;
use zeroize::Zeroizing;

/// Where the server listens unless `QUESAR_LISTEN` says otherwise: loopback,
/// because a reverse proxy terminates TLS in front of it.
const DEFAULT_LISTEN: &str = "127.0.0.1:8787";
/// The export `bun run build` writes, relative to the repo root.
const DEFAULT_SITE_DIR: &str = "server/site";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConfigError {
    InvalidListen(String),
    /// `QUESAR_API` is neither unset, `own` nor `darkmind`.
    UnknownApi(String),
    /// `QUESAR_API=darkmind` without this variable, or with one that cannot be used.
    ForwardNeeds(&'static str),
}

impl std::fmt::Display for ConfigError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::InvalidListen(raw) => {
                write!(f, "QUESAR_LISTEN is not a socket address: {raw}")
            }
            Self::UnknownApi(raw) => {
                write!(
                    f,
                    "QUESAR_API must be \"own\" or \"darkmind\", not \"{raw}\""
                )
            }
            Self::ForwardNeeds("DARKMIND_URL") => f.write_str(
                "QUESAR_API=darkmind needs DARKMIND_URL: an https origin, or http on this machine",
            ),
            Self::ForwardNeeds(name) => write!(f, "QUESAR_API=darkmind needs a usable {name}"),
        }
    }
}

impl std::error::Error for ConfigError {}

/// The raw environment, trimmed: a blank or whitespace-only value reads as unset.
#[derive(Clone, Default)]
pub struct Environment(HashMap<String, String>);

// Environment may contain arbitrary credentials, not just DARKMIND_KEY.
impl std::fmt::Debug for Environment {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Environment").finish_non_exhaustive()
    }
}

impl Environment {
    pub fn from_process() -> Self {
        Self(std::env::vars().collect())
    }

    pub fn from_pairs<K: Into<String>, V: Into<String>>(
        pairs: impl IntoIterator<Item = (K, V)>,
    ) -> Self {
        Self(
            pairs
                .into_iter()
                .map(|(k, v)| (k.into(), v.into()))
                .collect(),
        )
    }

    /// Every variable exactly as set (not trimmed, blanks included), for the
    /// checks that must treat "set to anything" as set.
    pub fn raw_pairs(&self) -> impl Iterator<Item = (&str, &str)> {
        self.0.iter().map(|(k, v)| (k.as_str(), v.as_str()))
    }

    pub(crate) fn raw(&self, name: &str) -> Option<&str> {
        self.0.get(name).map(String::as_str)
    }

    pub fn read(&self, name: &str) -> Option<&str> {
        self.raw(name)
            .map(str::trim)
            .filter(|value| !value.is_empty())
    }
}

/// `QUESAR_API=darkmind`: where `/api/*` is answered instead of here.
#[derive(Clone)]
pub struct ForwardTo {
    /// Scheme, host and port, without a trailing slash.
    pub origin: String,
    pub key: Zeroizing<String>,
}

impl std::fmt::Debug for ForwardTo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ForwardTo")
            .field("origin", &self.origin)
            .finish_non_exhaustive()
    }
}

impl ForwardTo {
    fn from_env(environment: &Environment) -> Result<Option<Self>, ConfigError> {
        match environment.read("QUESAR_API") {
            None | Some("own") => return Ok(None),
            Some("darkmind") => {}
            Some(other) => return Err(ConfigError::UnknownApi(other.to_owned())),
        }
        let origin = environment
            .read("DARKMIND_URL")
            .and_then(darkmind_origin)
            .ok_or(ConfigError::ForwardNeeds("DARKMIND_URL"))?;
        let key = environment
            .read("DARKMIND_KEY")
            .filter(|key| key.bytes().all(|byte| byte.is_ascii_graphic()))
            .ok_or(ConfigError::ForwardNeeds("DARKMIND_KEY"))?;
        Ok(Some(Self {
            origin,
            key: Zeroizing::new(key.to_owned()),
        }))
    }
}

#[derive(Debug, Clone)]
pub struct Config {
    pub listen: SocketAddr,
    /// The static export to serve.
    pub site_dir: PathBuf,
    /// `QUESAR_ENV=production`: readiness is enforced and traffic is refused
    /// until the configuration is sound.
    pub production: bool,
    /// `TRUSTED_PROXY`: which proxy header names the client address. Unset
    /// trusts none, so handlers key rate limits on the peer socket address.
    pub proxy_trust: ProxyTrust,
    /// Set when darkmind answers `/api/*` and this server only hosts the pages.
    pub forward: Option<ForwardTo>,
    pub environment: Environment,
}

impl Config {
    pub fn from_env(environment: Environment) -> Result<Self, ConfigError> {
        let raw_listen = environment.read("QUESAR_LISTEN").unwrap_or(DEFAULT_LISTEN);
        let listen = raw_listen
            .parse()
            .map_err(|_| ConfigError::InvalidListen(raw_listen.to_owned()))?;
        let site_dir = PathBuf::from(
            environment
                .read("QUESAR_SITE_DIR")
                .unwrap_or(DEFAULT_SITE_DIR),
        );
        let production = environment.read("QUESAR_ENV") == Some("production");
        let proxy_trust = ProxyTrust::from_setting(environment.read("TRUSTED_PROXY"));
        let forward = ForwardTo::from_env(&environment)?;
        Ok(Self {
            listen,
            site_dir,
            production,
            proxy_trust,
            forward,
            environment,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blank_values_read_as_unset() {
        let environment = Environment::from_pairs([("A", "  "), ("B", " value ")]);
        assert_eq!(environment.read("A"), None);
        assert_eq!(environment.read("B"), Some("value"));
        assert_eq!(environment.read("C"), None);
    }

    #[test]
    fn config_debug_never_prints_environment_values() {
        let config = Config::from_env(Environment::from_pairs([
            ("QUESAR_API", "darkmind"),
            ("DARKMIND_URL", "http://127.0.0.1:4242"),
            ("DARKMIND_KEY", "fixture-forward-secret"),
            ("UNRELATED_TOKEN", "fixture-another-secret"),
        ]))
        .unwrap();
        for rendered in [format!("{config:?}"), format!("{config:#?}")] {
            assert!(!rendered.contains("fixture-forward-secret"));
            assert!(!rendered.contains("fixture-another-secret"));
            assert!(!rendered.contains("UNRELATED_TOKEN"));
        }
        assert_eq!(
            config.environment.read("UNRELATED_TOKEN"),
            Some("fixture-another-secret")
        );
    }

    #[test]
    fn defaults_to_loopback_and_the_published_export() {
        let config = Config::from_env(Environment::default()).unwrap();
        assert_eq!(config.listen, "127.0.0.1:8787".parse().unwrap());
        assert_eq!(config.site_dir, PathBuf::from("server/site"));
        assert!(!config.production);
        assert_eq!(config.proxy_trust, ProxyTrust::None);
    }

    #[test]
    fn reads_the_trusted_proxy_and_ignores_unknown_values() {
        let read = |value: &str| {
            Config::from_env(Environment::from_pairs([("TRUSTED_PROXY", value)]))
                .unwrap()
                .proxy_trust
        };
        assert_eq!(read("x-real-ip"), ProxyTrust::XRealIp);
        assert_eq!(read("x-forwarded-for"), ProxyTrust::XForwardedFor);
        assert_eq!(read(" cloudflare "), ProxyTrust::Cloudflare);
        assert_eq!(read("Cloudflare"), ProxyTrust::None);
        assert_eq!(read("true"), ProxyTrust::None);
    }

    #[test]
    fn forwards_only_when_asked_and_only_with_an_address_and_a_key() {
        const URL: (&str, &str) = ("DARKMIND_URL", "http://127.0.0.1:4242/");
        const KEY: (&str, &str) = ("DARKMIND_KEY", "dh-1");
        const ON: (&str, &str) = ("QUESAR_API", "darkmind");
        let read = |pairs: &[(&str, &str)]| {
            Config::from_env(Environment::from_pairs(pairs.iter().copied())).map(|c| c.forward)
        };
        // The model provider alone does not hand over the API.
        assert!(read(&[URL, KEY]).unwrap().is_none());
        assert!(read(&[URL, KEY, ("QUESAR_API", "own")]).unwrap().is_none());
        let on = read(&[ON, URL, KEY]).unwrap().unwrap();
        assert_eq!(on.origin, "http://127.0.0.1:4242");
        assert!(!format!("{on:?}").contains("dh-1"));
        for (pairs, error) in [
            (&[ON, KEY][..], ConfigError::ForwardNeeds("DARKMIND_URL")),
            (&[ON, URL][..], ConfigError::ForwardNeeds("DARKMIND_KEY")),
            (
                &[ON, KEY, ("DARKMIND_URL", "http://10.0.0.5:4242")][..],
                ConfigError::ForwardNeeds("DARKMIND_URL"),
            ),
            (
                &[ON, URL, ("DARKMIND_KEY", "two words")][..],
                ConfigError::ForwardNeeds("DARKMIND_KEY"),
            ),
            (
                &[URL, KEY, ("QUESAR_API", "Darkmind")][..],
                ConfigError::UnknownApi("Darkmind".into()),
            ),
        ] {
            assert_eq!(read(pairs).unwrap_err(), error);
        }
    }

    #[test]
    fn rejects_a_listen_value_that_is_not_an_address() {
        let environment = Environment::from_pairs([("QUESAR_LISTEN", "localhost")]);
        assert_eq!(
            Config::from_env(environment).unwrap_err(),
            ConfigError::InvalidListen("localhost".into())
        );
    }
}
