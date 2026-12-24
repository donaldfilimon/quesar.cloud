/** Pilot invoices (`server/crates/quesar-services/src/commerce/`). */
import { serverFn } from "@/lib/api/client";

export type { CommerceOrder } from "@/lib/api/generated";

export const createPilotOrder = serverFn("commerce.createPilotOrder");
export const listCommerceOrders = serverFn("commerce.listCommerceOrders");
export const cancelCommerceOrder = serverFn("commerce.cancelCommerceOrder");
export const adminSettleCommerceOrder = serverFn("commerce.adminSettleCommerceOrder");
export const getCommerceReadiness = serverFn("commerce.getCommerceReadiness");
