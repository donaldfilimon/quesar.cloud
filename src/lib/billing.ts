/**
 * Billing plans and checkout. The plan catalog and the checkout decision are the
 * server's (`server/crates/quesar-services/src/billing.rs`): with no usable
 * `STRIPE_PAYMENT_LINK` it returns no plans at all, and an unavailable checkout
 * resolves as `{ ok: false, error, nextStep? }`.
 */
import { serverFn } from "@/lib/api/client";

export type { BillingPlan, BillingPlansResult, CheckoutResult } from "@/lib/api/generated";

export const getBillingPlans = serverFn("billing.getBillingPlans");
export const createCheckout = serverFn("billing.createCheckout");
