import { Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import {
  InvalidAuditCursorError,
  type AuditJournalEntry,
  type AuditJournalPage,
  type AuditJournalQuery,
  type AuditJournalReader,
} from "../../application/audit-journal.port";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function identifier(value: unknown): string | null {
  return typeof value === "string" && uuid.test(value) ? value : null;
}
function safeReferences(
  payload: unknown,
): Pick<
  AuditJournalEntry,
  "subject" | "actorUserId" | "actorType" | "occurredAt"
> {
  const data =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const subjects = [
    "complaintId",
    "reviewId",
    "messageId",
    "conversationId",
    "paymentId",
    "menuItemId",
    "categoryId",
    "orderId",
    "courierId",
    "restaurantId",
    "userId",
  ];
  const subjectKey = subjects.find((key) => identifier(data[key]) !== null);
  const actors = [
    "actorUserId",
    "changedByUserId",
    "adminUserId",
    "senderUserId",
    "reviewerUserId",
    "currentUserId",
  ];
  const actorKey = actors.find((key) => identifier(data[key]) !== null);
  const occurred =
    typeof data.occurredAt === "string" ? new Date(data.occurredAt) : null;
  return {
    subject: subjectKey
      ? {
          type: subjectKey.replace(/Id$/, ""),
          id: identifier(data[subjectKey])!,
        }
      : null,
    actorUserId: actorKey ? identifier(data[actorKey]) : null,
    actorType: actorKey
      ? "USER"
      : actors.some((key) => data[key] === "system")
        ? "SYSTEM"
        : "UNKNOWN",
    occurredAt:
      occurred && Number.isFinite(occurred.getTime())
        ? occurred.toISOString()
        : null,
  };
}

@Injectable()
export class PrismaAuditJournalReader implements AuditJournalReader {
  constructor(private readonly prisma: PrismaService) {}
  async read(query: AuditJournalQuery): Promise<AuditJournalPage> {
    const limit = Math.min(100, Math.max(1, query.limit));
    if (
      query.cursor &&
      !(await this.prisma.outboxEvent.findUnique({
        where: { id: query.cursor },
        select: { id: true },
      }))
    ) {
      throw new InvalidAuditCursorError("Journal cursor no longer exists");
    }
    const rows = await this.prisma.outboxEvent.findMany({
      where: {
        ...(query.eventType ? { type: query.eventType } : {}),
        ...(query.from || query.to
          ? { createdAt: { gte: query.from, lte: query.to } }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: limit + 1,
      select: {
        id: true,
        type: true,
        payload: true,
        createdAt: true,
        deliveredAt: true,
        handlerIds: true,
        attempts: true,
        lastError: true,
      },
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map(
        (row): AuditJournalEntry => ({
          id: row.id,
          eventType: row.type,
          ...safeReferences(row.payload),
          recordedAt: row.createdAt.toISOString(),
          deliveryStatus:
            row.handlerIds.length === 0
              ? "NOT_REQUIRED"
              : row.deliveredAt
                ? "DELIVERED"
                : row.lastError
                  ? "RETRYING"
                  : "PENDING",
          attempts: row.attempts,
        }),
      ),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }
}
