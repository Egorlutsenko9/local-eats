import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import type { ComplaintAction, ComplaintStatus } from "../domain/complaint";
export class RegisterComplaintDto {
  @ApiProperty() @IsUUID() orderId!: string;
  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  description!: string;
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  registrationKey!: string;
}
export class ComplaintActionDto {
  @ApiProperty({
    enum: [
      "START_REVIEW",
      "REQUEST_RESTAURANT",
      "RESPOND",
      "RESOLVE",
      "REJECT",
    ],
  })
  @IsIn(["START_REVIEW", "REQUEST_RESTAURANT", "RESPOND", "RESOLVE", "REJECT"])
  action!: ComplaintAction;
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) expectedVersion!: number;
  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MaxLength(2000)
  reason!: string;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(100) commandKey!: string;
}
export class ComplaintResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() restaurantId!: string;
  @ApiProperty() requesterUserId!: string;
  @ApiProperty() registrationKey!: string;
  @ApiProperty() description!: string;
  @ApiProperty({
    enum: [
      "REGISTERED",
      "IN_REVIEW",
      "WAITING_RESTAURANT",
      "RESOLVED",
      "REJECTED",
    ],
  })
  status!: ComplaintStatus;
  @ApiProperty() version!: number;
  @ApiPropertyOptional({ nullable: true }) restaurantResponse!: string | null;
  @ApiPropertyOptional({ nullable: true }) resolutionReason!: string | null;
  @ApiPropertyOptional({ type: String, format: "date-time", nullable: true })
  resolvedAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
}
