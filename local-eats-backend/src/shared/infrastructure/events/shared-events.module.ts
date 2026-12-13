import { DurableDomainEventPublisher } from "./durable-domain-event-publisher";
import { AUDIT_JOURNAL_READER } from "../../application/audit-journal.port";
import { PrismaAuditJournalReader } from "./prisma-audit-journal.reader";
import { Global, Module } from "@nestjs/common";
import { DOMAIN_EVENT_PUBLISHER } from "../../domain/events/domain-event-publisher.port";
import { InProcessDomainEventPublisher } from "./in-process-domain-event-publisher";

@Global()
@Module({
  providers: [
    { provide: AUDIT_JOURNAL_READER, useClass: PrismaAuditJournalReader },
    DurableDomainEventPublisher,
    {
      provide: InProcessDomainEventPublisher,
      useExisting: DurableDomainEventPublisher,
    },
    {
      provide: DOMAIN_EVENT_PUBLISHER,
      useExisting: InProcessDomainEventPublisher,
    },
  ],
  exports: [
    DOMAIN_EVENT_PUBLISHER,
    InProcessDomainEventPublisher,
    AUDIT_JOURNAL_READER,
  ],
})
export class SharedEventsModule {}
