//! The invoice rules (`commerce.server.ts`). Money and product are fixed here
//! and never come from a request.

use std::fmt;
use std::sync::Arc;

use quesar_auth::Clock;
use quesar_auth::deletion::{BoxFuture, CommerceUnlinkError, CommerceUnlinker};
use quesar_contract::commerce::{
    CommerceCurrency, CommerceOrder, CommerceOrderStatus, CommerceProduct,
};
use serde::{Deserialize, Serialize};

use super::CommerceError;
use super::store::{Change, WdbxStore, derived_id};
use crate::console::iso;
use crate::crypto::{CryptoError, SealingKeys};
use crate::text::{js_trim, utf16_len};

const SCHEMA: &str = "quesar-commerce-invoice-v1";
const DESCRIPTION: &str = "One month of scoped Pilot engineering engagement. Scope agreed before work begins. No automatic renewal or hosted model entitlement.";
const AMOUNT_MINOR: u32 = 250_000;
/// Created, settled or cancelled, and one unlink each for buyer and settler.
const EVENTS_MAX: usize = 4;
const DELETED_ACCOUNT: &str = "deleted-account";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Action {
    Created,
    Paid,
    Cancelled,
    AccountUnlinked,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Event {
    action: Action,
    actor: Option<String>,
    at: String,
}

/// What a ledger holds, sealed. The field order is the TypeScript's.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Invoice {
    schema: String,
    order: CommerceOrder,
    user_id: Option<String>,
    idempotency_key: Option<String>,
    payment_reference: Option<String>,
    settled_by: Option<String>,
    events: Vec<Event>,
}

impl Invoice {
    /// The rules no stored invoice may break, on the way in and out.
    fn is_valid(&self) -> bool {
        let settled = [
            &self.order.paid_at,
            &self.payment_reference,
            &self.settled_by,
        ];
        let paid = self.order.status == CommerceOrderStatus::Paid;
        self.schema == SCHEMA
            && self.order.amount_minor == AMOUNT_MINOR
            && self.events.len() <= EVENTS_MAX
            && settled.iter().all(|fact| fact.is_some() == paid)
    }

    fn involves(&self, user_id: &str) -> bool {
        let is = |id: &Option<String>| id.as_deref() == Some(user_id);
        is(&self.user_id)
            || is(&self.settled_by)
            || self.events.iter().any(|event| is(&event.actor))
    }
}

/// `None` keeps the stored invoice.
type Next<T> = Result<(Option<Invoice>, T), CommerceError>;

pub struct CommerceRepository {
    store: WdbxStore,
    sealing: SealingKeys,
    clock: Arc<dyn Clock>,
}

impl fmt::Debug for CommerceRepository {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("CommerceRepository").finish_non_exhaustive()
    }
}

/// A payment reference as it is stored: an external transaction identifier.
fn reference(text: &str) -> Result<&str, CommerceError> {
    let text = js_trim(text);
    if !(3..=160).contains(&utf16_len(text)) || text.chars().any(|c| c.is_ascii_control()) {
        return Err(CommerceError::InvalidReference);
    }
    Ok(text)
}

impl CommerceRepository {
    pub fn new(store: WdbxStore, sealing: SealingKeys, clock: Arc<dyn Clock>) -> Self {
        Self {
            store,
            sealing,
            clock,
        }
    }

    fn now(&self) -> String {
        iso(self.clock.now())
    }

    fn open(&self, id: &str, sealed: &str) -> Result<Invoice, CommerceError> {
        let text = self
            .sealing
            .open(sealed, &format!("commerce:{id}"))
            .map_err(unsealable)?;
        serde_json::from_str::<Invoice>(&text)
            .ok()
            .filter(|invoice| invoice.is_valid() && invoice.order.id == id)
            .ok_or(CommerceError::Operator("A stored invoice is not valid."))
    }

    fn seal(&self, id: &str, invoice: &Invoice) -> Result<String, CommerceError> {
        const INVALID: CommerceError = CommerceError::Operator("An invoice change is not valid.");
        if !invoice.is_valid() {
            return Err(INVALID);
        }
        let text = serde_json::to_string(invoice).map_err(|_| INVALID)?;
        self.sealing
            .seal(&text, &format!("commerce:{id}"))
            .map_err(unsealable)
    }

    async fn mutate<T>(
        &self,
        id: &str,
        create: bool,
        mut action: impl FnMut(Option<Invoice>) -> Next<T>,
    ) -> Result<T, CommerceError> {
        self.store
            .update(id, create, |sealed| {
                let invoice = sealed.map(|sealed| self.open(id, sealed)).transpose()?;
                let (next, result) = action(invoice)?;
                let value = next.map(|next| self.seal(id, &next)).transpose()?;
                Ok(Change { value, result })
            })
            .await
    }

    /// The buyer's invoice for `key`, made on first use.
    pub async fn create(&self, user_id: &str, key: &str) -> Result<CommerceOrder, CommerceError> {
        let id = derived_id(&["quesar-invoice-v1", user_id, key]);
        let _lock = self.store.lock_account(user_id).await?;
        if self.store.account_deleted(user_id, false).await? {
            return Err(CommerceError::AccountUnavailable);
        }
        self.mutate(&id, true, |invoice| {
            if let Some(invoice) = invoice {
                let same = invoice.user_id.as_deref() == Some(user_id)
                    && invoice.idempotency_key.as_deref() == Some(key);
                return if same {
                    Ok((None, invoice.order))
                } else {
                    Err(CommerceError::RequestUnavailable)
                };
            }
            let now = self.now();
            let order = CommerceOrder {
                id: id.clone(),
                invoice_number: format!("QSR-{}", id.to_uppercase()),
                product: CommerceProduct::Pilot,
                description: DESCRIPTION.to_owned(),
                currency: CommerceCurrency::Usd,
                amount_minor: AMOUNT_MINOR,
                status: CommerceOrderStatus::AwaitingPayment,
                created_at: now.clone(),
                paid_at: None,
            };
            let invoice = Invoice {
                schema: SCHEMA.to_owned(),
                order: order.clone(),
                user_id: Some(user_id.to_owned()),
                idempotency_key: Some(key.to_owned()),
                payment_reference: None,
                settled_by: None,
                events: vec![Event {
                    action: Action::Created,
                    actor: Some(user_id.to_owned()),
                    at: now,
                }],
            };
            Ok((Some(invoice), order))
        })
        .await
    }

    /// The buyer's invoices, newest first. One that cannot be read fails the
    /// list: it might be theirs.
    pub async fn list(&self, user_id: &str) -> Result<Vec<CommerceOrder>, CommerceError> {
        let mut found = Vec::new();
        for id in self.store.ids()? {
            let order = self
                .mutate(&id, false, |invoice| {
                    let mine = invoice.filter(|i| i.user_id.as_deref() == Some(user_id));
                    Ok((None, mine.map(|invoice| invoice.order)))
                })
                .await?;
            found.extend(order);
        }
        found.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(found)
    }

    pub async fn cancel(
        &self,
        user_id: &str,
        order_id: &str,
    ) -> Result<CommerceOrder, CommerceError> {
        self.mutate(order_id, false, |invoice| {
            let mut invoice = invoice
                .filter(|invoice| invoice.user_id.as_deref() == Some(user_id))
                .ok_or(CommerceError::InvoiceUnavailable)?;
            match invoice.order.status {
                CommerceOrderStatus::Paid => return Err(CommerceError::InvoiceUnavailable),
                CommerceOrderStatus::Cancelled => return Ok((None, invoice.order)),
                CommerceOrderStatus::AwaitingPayment => {}
            }
            invoice.order.status = CommerceOrderStatus::Cancelled;
            invoice.events.push(Event {
                action: Action::Cancelled,
                actor: Some(user_id.to_owned()),
                at: self.now(),
            });
            let order = invoice.order.clone();
            Ok((Some(invoice), order))
        })
        .await
    }

    /// Records a payment confirmed elsewhere. The caller must have checked,
    /// for this very request, that `actor_id` is an administrator.
    pub async fn settle(
        &self,
        actor_id: &str,
        order_id: &str,
        payment_reference: &str,
    ) -> Result<CommerceOrder, CommerceError> {
        let reference = reference(payment_reference)?;
        let _lock = self.store.lock_account(actor_id).await?;
        if self.store.account_deleted(actor_id, false).await? {
            return Err(CommerceError::AccountUnavailable);
        }
        self.mutate(order_id, false, |invoice| {
            let mut invoice = invoice.ok_or(CommerceError::InvoiceUnavailable)?;
            match invoice.order.status {
                CommerceOrderStatus::Cancelled => return Err(CommerceError::InvoiceUnavailable),
                CommerceOrderStatus::Paid => {
                    let same = invoice.settled_by.as_deref() == Some(actor_id)
                        && invoice.payment_reference.as_deref() == Some(reference);
                    return if same {
                        Ok((None, invoice.order))
                    } else {
                        Err(CommerceError::InvoiceUnavailable)
                    };
                }
                CommerceOrderStatus::AwaitingPayment => {}
            }
            let now = self.now();
            invoice.order.status = CommerceOrderStatus::Paid;
            invoice.order.paid_at = Some(now.clone());
            invoice.payment_reference = Some(reference.to_owned());
            invoice.settled_by = Some(actor_id.to_owned());
            invoice.events.push(Event {
                action: Action::Paid,
                actor: Some(actor_id.to_owned()),
                at: now,
            });
            let order = invoice.order.clone();
            Ok((Some(invoice), order))
        })
        .await
    }

    /// Removes every link from an invoice to the account and refuses the
    /// account new ones. The invoices themselves are business records and stay.
    pub async fn unlink(&self, user_id: &str) -> Result<u64, CommerceError> {
        let _lock = self.store.lock_account(user_id).await?;
        self.store.account_deleted(user_id, true).await?;
        let mut count = 0;
        for id in self.store.ids()? {
            let changed = self
                .mutate(&id, false, |invoice| {
                    let Some(mut invoice) = invoice.filter(|i| i.involves(user_id)) else {
                        return Ok((None, false));
                    };
                    if invoice.user_id.as_deref() == Some(user_id) {
                        invoice.user_id = None;
                        invoice.idempotency_key = None;
                    }
                    if invoice.settled_by.as_deref() == Some(user_id) {
                        invoice.settled_by = Some(DELETED_ACCOUNT.to_owned());
                    }
                    for event in &mut invoice.events {
                        event.actor.take_if(|actor| actor.as_str() == user_id);
                    }
                    invoice.events.push(Event {
                        action: Action::AccountUnlinked,
                        actor: None,
                        at: self.now(),
                    });
                    Ok((Some(invoice), true))
                })
                .await?;
            count += u64::from(changed);
        }
        Ok(count)
    }
}

fn unsealable(error: CryptoError) -> CommerceError {
    CommerceError::Operator(match error {
        CryptoError::NotConfigured | CryptoError::InvalidKey => {
            "Invoice encryption is not configured."
        }
        _ => "A stored invoice does not open.",
    })
}

impl CommerceUnlinker for CommerceRepository {
    fn unlink_account<'a>(
        &'a self,
        user_id: &'a str,
    ) -> BoxFuture<'a, Result<u64, CommerceUnlinkError>> {
        Box::pin(async move {
            self.unlink(user_id).await.map_err(|error| {
                tracing::error!(%error, "invoices could not be unlinked from an account");
                CommerceUnlinkError::Failed
            })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `server/contract/commerce-vectors.json`, written by the TypeScript.
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Vectors {
        identities: Vec<Identity>,
        states: Vec<String>,
    }

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Identity {
        user_id: String,
        key: String,
        id: String,
    }

    #[test]
    fn invoices_are_the_ones_the_typescript_writes() {
        let vectors: Vectors =
            serde_json::from_str(include_str!("../../../../contract/commerce-vectors.json"))
                .unwrap();
        for case in &vectors.identities {
            let parts = ["quesar-invoice-v1", &case.user_id, &case.key];
            assert_eq!(derived_id(&parts), case.id);
        }
        assert!(vectors.states.len() >= 4);
        for state in &vectors.states {
            let invoice: Invoice = serde_json::from_str(state).unwrap();
            assert!(invoice.is_valid());
            assert_eq!(invoice.order.description, DESCRIPTION);
            assert_eq!(&serde_json::to_string(&invoice).unwrap(), state);
        }
    }

    #[test]
    fn a_reference_is_3_to_160_units_without_control_characters() {
        assert_eq!(reference("  wire-1 \n"), Ok("wire-1"));
        let long = "x".repeat(158) + "😀";
        assert_eq!(reference(&long), Ok(long.as_str()));
        for bad in [
            "",
            "  ab  ",
            "\n",
            "a\u{7f}bc",
            "a\nbc",
            &(long.clone() + "x"),
        ] {
            assert_eq!(reference(bad), Err(CommerceError::InvalidReference));
        }
    }
}
