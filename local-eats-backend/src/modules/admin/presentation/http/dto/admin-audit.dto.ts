import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import type {
  AuditJournalEntry,
  AuditJournalPage,
} from "../../../../../shared/application/audit-journal.port";
export class AdminAuditQueryDto {
  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsInt()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit = 25;
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  cursor?: string;
  @ApiPropertyOptional({ description: "Exact domain event type" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z][A-Za-z0-9]*$/)
  eventType?: string;
  @ApiPropertyOptional({
    type: String,
    format: "date-time",
    description: "Inclusive persisted timestamp lower bound",
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;
  @ApiPropertyOptional({
    type: String,
    format: "date-time",
    description: "Inclusive persisted timestamp upper bound",
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}
export class AuditSubjectDto {
  @ApiProperty() type!: string;
  @ApiProperty({ format: "uuid" }) id!: string;
}
export class AdminAuditEntryDto implements AuditJournalEntry {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() eventType!: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  occurredAt!: string | null;
  @ApiProperty({ type: String, format: "date-time" }) recordedAt!: string;
  @ApiProperty({ type: AuditSubjectDto, nullable: true })
  subject!: AuditSubjectDto | null;
  @ApiProperty({ type: String, nullable: true }) actorUserId!: string | null;
  @ApiProperty({ enum: ["USER", "SYSTEM", "UNKNOWN"] })
  actorType!: AuditJournalEntry["actorType"];
  @ApiProperty({ enum: ["PENDING", "RETRYING", "DELIVERED", "NOT_REQUIRED"] })
  deliveryStatus!: AuditJournalEntry["deliveryStatus"];
  @ApiProperty({ minimum: 0 }) attempts!: number;
}
export class AdminAuditPageDto implements AuditJournalPage {
  @ApiProperty({ type: [AdminAuditEntryDto] }) items!: AdminAuditEntryDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
