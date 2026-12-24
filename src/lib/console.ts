/**
 * The console's Chat, Usage and My audits tabs, and /admin. Every call is scoped to
 * the session by the server, which re-checks the admin decision on each admin call.
 * Expected refusals come back as `{ ok: false, reason, message }`, never as a
 * thrown error, so the UI can show them honestly.
 */
import { serverFn } from "@/lib/api/client";
import type { AuditOpened, AuditReason, ChatReason, ChatReply, Outcome } from "@/lib/api/generated";

export type {
  AdminStatus,
  AuditContent,
  AuditRecord,
  AuditSummary,
  ChatConsent,
  ChatTurn,
  ConsoleStatus,
  InquiryRow,
  TelemetrySummary,
  Usage,
} from "@/lib/api/generated";
export type ChatResult = Outcome<ChatReply, ChatReason>;
export type ReadResult = Outcome<AuditOpened, AuditReason>;

export const getConsoleStatus = serverFn("console.getConsoleStatus");
export const acceptConsent = serverFn("console.acceptConsent");
export const withdrawConsent = serverFn("console.withdrawConsent");
export const getMyUsage = serverFn("console.getMyUsage");
export const listMyAudits = serverFn("console.listMyAudits");
export const readMyAudit = serverFn("console.readMyAudit");
export const deleteMyAudit = serverFn("console.deleteMyAudit");
export const getAdminStatus = serverFn("console.getAdminStatus");
export const adminAudits = serverFn("console.adminAudits");
export const adminReadAuditFn = serverFn("console.adminReadAuditFn");
export const adminDeleteAuditFn = serverFn("console.adminDeleteAuditFn");
export const adminTelemetry = serverFn("console.adminTelemetry");
export const adminInquiries = serverFn("console.adminInquiries");
