import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service";
import { PrismaUnitOfWork } from "../database/prisma-unit-of-work";
import { InProcessDomainEventPublisher } from "./in-process-domain-event-publisher";
import { DomainEvent } from "../../domain/events/domain-event.base";

type EventClass<T extends DomainEvent = DomainEvent> = abstract new (
  ...args: any[]
) => T;
type Subscription = {
  id: string;
  eventClass: EventClass;
  handle: (event: DomainEvent) => Promise<void>;
};
function revive(value: unknown, key = ""): unknown {
  if (
    typeof value === "string" &&
    /At$/.test(key) &&
    /^\d{4}-\d{2}-\d{2}T/.test(value)
  )
    return new Date(value);
  if (Array.isArray(value)) return value.map((v) => revive(v));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, revive(v, k)]),
    );
  return value;
}

/** Durable publisher; the old class token is retained only as a subscription registry API. */
@Injectable()
export class DurableDomainEventPublisher
  extends InProcessDomainEventPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly subscriptions = new Map<string, Subscription[]>();
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  private readonly log = new Logger(DurableDomainEventPublisher.name);
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  override subscribe<T extends DomainEvent>(
    eventClass: EventClass<T>,
    handler: (event: T) => Promise<void>,
    handlerId?: string,
  ): void {
    if (!handlerId)
      throw new Error(`A stable handler ID is required for ${eventClass.name}`);
    const entries = this.subscriptions.get(eventClass.name) ?? [];
    if (entries.some((s) => s.id === handlerId))
      throw new Error(`Duplicate handler ${handlerId}`);
    entries.push({
      id: handlerId,
      eventClass,
      handle: handler as Subscription["handle"],
    });
    this.subscriptions.set(eventClass.name, entries);
  }

  override async publishAll(events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      const subscriptions =
        this.subscriptions.get(event.constructor.name) ?? [];
      // Persist the intended consumers, including an explicit empty list for audit-only events.
      await this.prisma.outboxEvent.upsert({
        where: { id: event.eventId },
        update: {},
        create: {
          id: event.eventId,
          type: event.constructor.name,
          payload: JSON.parse(JSON.stringify(event)) as Prisma.InputJsonValue,
          handlerIds: subscriptions.map((s) => s.id),
        },
      });
    }
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.drain().catch((e) => this.log.error(e));
    }, 1000);
    this.timer.unref();
    void this.drain().catch((e) => this.log.error(e));
  }
  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    while (this.running)
      await new Promise((resolve) => setTimeout(resolve, 10));
  }

  async drain(limit = 50, now = new Date()): Promise<void> {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      for (let i = 0; i < limit && !this.stopping; i++) {
        const row = await this.prisma.outboxEvent.findFirst({
          where: {
            deliveredAt: null,
            availableAt: { lte: now },
            OR: [{ leasedUntil: null }, { leasedUntil: { lte: now } }],
          },
          orderBy: { createdAt: "asc" },
        });
        if (!row) break;
        const leaseToken = randomUUID();
        const claimed = await this.prisma.outboxEvent.updateMany({
          where: {
            id: row.id,
            deliveredAt: null,
            OR: [{ leasedUntil: null }, { leasedUntil: { lte: now } }],
          },
          data: {
            leaseToken,
            leasedUntil: new Date(now.getTime() + 60_000),
            attempts: { increment: 1 },
          },
        });
        if (claimed.count !== 1) continue;
        try {
          for (const handlerId of row.handlerIds) {
            const subscription = this.subscriptions
              .get(row.type)
              ?.find((s) => s.id === handlerId);
            if (!subscription)
              throw new Error(
                `Unregistered event handler ${row.type}/${handlerId}`,
              );
            await new PrismaUnitOfWork(this.prisma).run(async () => {
              const receiptKey = { eventId: row.id, handlerId };
              if (
                await this.prisma.outboxReceipt.findUnique({
                  where: { eventId_handlerId: receiptKey },
                })
              )
                return;
              const event = Object.assign(
                Object.create(subscription.eventClass.prototype),
                revive(row.payload),
              );
              await subscription.handle(event);
              // All handler DB work and its deduplication receipt share the same transaction.
              await this.prisma.outboxReceipt.create({ data: receiptKey });
            });
          }
          await this.prisma.outboxEvent.updateMany({
            where: { id: row.id, leaseToken },
            data: {
              deliveredAt: new Date(),
              leasedUntil: null,
              leaseToken: null,
              lastError: null,
            },
          });
        } catch (error) {
          await this.prisma.outboxEvent.updateMany({
            where: { id: row.id, leaseToken },
            data: {
              availableAt: new Date(
                now.getTime() +
                  Math.min(60_000, 1000 * 2 ** Math.min(row.attempts, 6)),
              ),
              leasedUntil: null,
              leaseToken: null,
              lastError: String(error).slice(0, 2000),
            },
          });
        }
      }
    } finally {
      this.running = false;
    }
  }
}
