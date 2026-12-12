export type AuditJournalQuery = {
  limit: number;
  cursor?: string;
  eventType?: string;
  from?: Date;
  to?: Date;
};
export type AuditJournalEntry = {
  id: string;
  eventType: string;
  occurredAt: string | null;
  recordedAt: string;
  subject: { type: string; id: string } | null;
  actorUserId: string | null;
  actorType: "USER" | "SYSTEM" | "UNKNOWN";
  deliveryStatus: "PENDING" | "RETRYING" | "DELIVERED" | "NOT_REQUIRED";
  attempts: number;
};
export type AuditJournalPage = {
  items: AuditJournalEntry[];
  nextCursor: string | null;
};
export class InvalidAuditCursorError extends Error {}
export interface AuditJournalReader {
  read(query: AuditJournalQuery): Promise<AuditJournalPage>;
}
/** IAudit is a read-only projection of committed event facts. No write capability. */
export const AUDIT_JOURNAL_READER = Symbol("AUDIT_JOURNAL_READER");
