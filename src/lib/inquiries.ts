/**
 * Contact inquiries: the public submit call and the Turnstile config `/contact`
 * needs. The server attributes an inquiry to the session when there is one.
 */
import { serverFn } from "@/lib/api/client";

export { INQUIRY_LIMITS, TOPICS, type InquiryTopic } from "@/lib/inquiry-rules";
export type { InquiryResult, TurnstileConfig } from "@/lib/api/generated";

export const sendInquiry = serverFn("inquiries.sendInquiry");
/** The public Turnstile site key, read from the server environment (never bundled). */
export const getTurnstileConfig = serverFn("inquiries.getTurnstileConfig");
