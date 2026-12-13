import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";
export class CreatePaymentRequestDto {
  @ApiPropertyOptional({
    description:
      "Stable key for a retry attempt; reuse it when retrying an uncertain request",
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  idempotencyKey?: string;
}
