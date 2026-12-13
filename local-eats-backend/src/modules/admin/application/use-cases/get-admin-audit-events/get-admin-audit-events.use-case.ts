import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  AUDIT_JOURNAL_READER,
  InvalidAuditCursorError,
  type AuditJournalReader,
  type AuditJournalQuery,
  type AuditJournalPage,
} from "../../../../../shared/application/audit-journal.port";
@Injectable()
export class GetAdminAuditEventsUseCase {
  constructor(
    @Inject(AUDIT_JOURNAL_READER) private readonly journal: AuditJournalReader,
  ) {}
  async execute(query: AuditJournalQuery): Promise<AuditJournalPage> {
    if (
      !Number.isSafeInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > 100
    ) {
      throw new BadRequestException(
        "Journal page size must be between 1 and 100",
      );
    }
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException(
        "The start of the period must not follow its end",
      );
    }
    try {
      return await this.journal.read(query);
    } catch (error) {
      if (error instanceof InvalidAuditCursorError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }
}
