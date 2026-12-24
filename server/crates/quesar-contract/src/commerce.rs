//! Pilot invoices (`src/lib/commerce.ts`, `src/lib/server/commerce.server.ts`).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::{NoInput, ServerFunction};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
pub enum PaymentMode {
    ManualInvoice,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(rename_all = "snake_case")]
pub enum CommerceStorage {
    Wdbx,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename_all = "camelCase")]
pub struct CommerceReadiness {
    pub configured: bool,
    pub payment_mode: PaymentMode,
    pub storage: CommerceStorage,
}

pub struct GetCommerceReadiness;
impl ServerFunction for GetCommerceReadiness {
    const NAME: &'static str = "commerce.getCommerceReadiness";
    type Input = NoInput;
    type Output = CommerceReadiness;
}

/// The one thing that can be invoiced.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum CommerceProduct {
    Pilot,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
pub enum CommerceCurrency {
    #[serde(rename = "USD")]
    Usd,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum CommerceOrderStatus {
    AwaitingPayment,
    Paid,
    Cancelled,
}

/// An invoice as its buyer sees it. The field order is the stored one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CommerceOrder {
    pub id: String,
    pub invoice_number: String,
    pub product: CommerceProduct,
    pub description: String,
    pub currency: CommerceCurrency,
    /// Cents.
    pub amount_minor: u32,
    pub status: CommerceOrderStatus,
    pub created_at: String,
    pub paid_at: Option<String>,
}

#[derive(Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreatePilotOrderInput {
    /// A UUID the client keeps across retries: the same key is the same invoice.
    pub idempotency_key: String,
}

#[derive(Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CancelCommerceOrderInput {
    pub order_id: String,
}

#[derive(Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SettleCommerceOrderInput {
    pub order_id: String,
    pub payment_reference: String,
}

pub struct CreatePilotOrder;
impl ServerFunction for CreatePilotOrder {
    const NAME: &'static str = "commerce.createPilotOrder";
    type Input = CreatePilotOrderInput;
    type Output = CommerceOrder;
}

pub struct ListCommerceOrders;
impl ServerFunction for ListCommerceOrders {
    const NAME: &'static str = "commerce.listCommerceOrders";
    type Input = NoInput;
    type Output = Vec<CommerceOrder>;
}

pub struct CancelCommerceOrder;
impl ServerFunction for CancelCommerceOrder {
    const NAME: &'static str = "commerce.cancelCommerceOrder";
    type Input = CancelCommerceOrderInput;
    type Output = CommerceOrder;
}

pub struct AdminSettleCommerceOrder;
impl ServerFunction for AdminSettleCommerceOrder {
    const NAME: &'static str = "commerce.adminSettleCommerceOrder";
    type Input = SettleCommerceOrderInput;
    type Output = CommerceOrder;
}
