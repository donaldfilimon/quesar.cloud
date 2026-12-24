//! Pilot invoices (`src/lib/server/commerce*.server.ts`). Each is one sealed
//! snapshot in its own WDBX ledger, written by running the native `wdbx`
//! binary; nothing about money is in Postgres. `store` is the ledger adapter
//! and `repository` the invoice rules.
//!
//! [`readiness`] reads the environment only and answers no secrets.

mod repository;
mod store;

use std::fmt;
use std::path::Path;

pub use repository::CommerceRepository;
pub use store::{WdbxOptions, WdbxStore};

use crate::text::js_trim;

/// What readiness reads. The WDBX values are exactly as the process has them,
/// not trimmed (`wdbxOptions` reads `process.env` directly), so a value with
/// a stray space is not an absolute path; `database_url` is judged after
/// trimming, as the TypeScript does.
#[derive(Debug, Clone, Default)]
pub struct CommerceInputs {
    pub wdbx_binary: Option<String>,
    pub wdbx_directory: Option<String>,
    pub wdbx_config: Option<String>,
    pub wdbx_host_key: Option<String>,
    pub database_url: Option<String>,
    /// A configured public origin (`PUBLIC_ORIGIN`, or `BETTER_AUTH_URL` until
    /// that name is retired), already trimmed by the caller.
    pub public_origin: Option<String>,
    /// Whether a usable `APP_ENCRYPTION_KEY` is set
    /// ([`SealingKeys::configured`](crate::crypto::SealingKeys::configured)).
    pub encryption_configured: bool,
}

/// Why an invoice operation stopped. No variant names a path, a user or
/// anything of an invoice; [`Self::Operator`] is for the log, not the caller.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CommerceError {
    /// Cancel or settle: missing, someone else's, or no longer awaiting payment.
    InvoiceUnavailable,
    /// The invoice of this key belongs to another request.
    RequestUnavailable,
    /// The acting account was deleted.
    AccountUnavailable,
    InvalidReference,
    /// Another writer holds the account's or the creation lock.
    Busy,
    /// Every attempt ended without confirmation; the same key is safe to retry.
    Unconfirmed,
    /// The native command failed before anything was written.
    LedgerUnavailable,
    /// No room for another invoice.
    Capacity,
    /// The host needs its operator: what is wrong with it.
    Operator(&'static str),
}

impl fmt::Display for CommerceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::InvoiceUnavailable => "Invoice unavailable or no longer awaiting payment.",
            Self::RequestUnavailable => "Invoice request unavailable.",
            Self::AccountUnavailable => "Invoice account unavailable.",
            Self::InvalidReference => "A payment reference of 3–160 characters is required.",
            Self::Busy => {
                "Invoice admission is busy; retry later. A stopped writer lock requires operator review."
            }
            Self::Unconfirmed => {
                "WDBX invoice operation could not be confirmed; retry the same request identifier."
            }
            Self::LedgerUnavailable => {
                "WDBX invoice ledger unavailable; operator review required."
            }
            Self::Capacity => "Commerce invoice capacity reached; contact sales.",
            Self::Operator(what) => what,
        })
    }
}

impl std::error::Error for CommerceError {}

fn is_absolute(value: &str) -> bool {
    !value.is_empty() && Path::new(value).is_absolute()
}

fn absolute(value: &Option<String>) -> bool {
    value.as_deref().is_some_and(is_absolute)
}

fn present(value: &Option<String>) -> bool {
    value
        .as_deref()
        .is_some_and(|value| !js_trim(value).is_empty())
}

/// Whether invoicing could run: all four WDBX paths absolute, a database, a
/// public origin and a sealing key. It proves nothing about the binary itself.
pub fn readiness(inputs: &CommerceInputs) -> bool {
    absolute(&inputs.wdbx_binary)
        && absolute(&inputs.wdbx_directory)
        && absolute(&inputs.wdbx_config)
        && absolute(&inputs.wdbx_host_key)
        && present(&inputs.database_url)
        && present(&inputs.public_origin)
        && inputs.encryption_configured
}

#[cfg(test)]
mod tests {
    use super::*;

    fn complete() -> CommerceInputs {
        CommerceInputs {
            wdbx_binary: Some("/opt/wdbx/bin/wdbx".into()),
            wdbx_directory: Some("/var/lib/wdbx".into()),
            wdbx_config: Some("/etc/wdbx/config".into()),
            wdbx_host_key: Some("/etc/wdbx/host-key".into()),
            database_url: Some("postgres://u@h/db".into()),
            public_origin: Some("https://quesar.cloud".into()),
            encryption_configured: true,
        }
    }

    #[test]
    fn a_complete_environment_is_ready() {
        assert!(readiness(&complete()));
    }

    #[test]
    fn each_missing_input_alone_turns_it_false() {
        type Edit = fn(&mut CommerceInputs);
        let cases: [(&str, Edit); 10] = [
            ("binary unset", |i| i.wdbx_binary = None),
            ("binary relative", |i| i.wdbx_binary = Some("wdbx".into())),
            ("binary empty", |i| i.wdbx_binary = Some(String::new())),
            ("directory unset", |i| i.wdbx_directory = None),
            ("config relative", |i| {
                i.wdbx_config = Some("./config".into())
            }),
            ("host key unset", |i| i.wdbx_host_key = None),
            ("database whitespace", |i| {
                i.database_url = Some("  \t".into())
            }),
            ("database unset", |i| i.database_url = None),
            ("origin unset", |i| i.public_origin = None),
            ("no sealing key", |i| i.encryption_configured = false),
        ];
        for (name, edit) in cases {
            let mut inputs = complete();
            edit(&mut inputs);
            assert!(!readiness(&inputs), "{name}");
        }
    }

    #[test]
    fn wdbx_values_are_not_trimmed() {
        let mut inputs = complete();
        inputs.wdbx_binary = Some(" /opt/wdbx/bin/wdbx".into());
        assert!(!readiness(&inputs));
    }
}
