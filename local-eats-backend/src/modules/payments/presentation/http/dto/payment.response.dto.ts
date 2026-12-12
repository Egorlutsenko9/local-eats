import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PaymentProvider } from "../../../domain/enums/payment-provider.enum";
import { PaymentStatus } from "../../../domain/enums/payment-status.enum";
import { Currency } from "../../../domain/enums/currency.enum";

class PaymentAttemptResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ nullable: true }) providerPaymentId!: string | null;
  @ApiProperty() amount!: number;
  @ApiProperty() currency!: string;
  @ApiProperty({ type: String, format: "date-time" }) expiresAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty() refundPending!: boolean;
  @ApiPropertyOptional() reconciliationRequired?: boolean;
}
export class PaymentResponseDto {
  @ApiProperty({ type: [PaymentAttemptResponseDto] })
  attempts!: PaymentAttemptResponseDto[];
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderId!: string;

  @ApiProperty({ enum: PaymentProvider })
  provider!: PaymentProvider;

  @ApiProperty({ enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiProperty()
  amount!: number;

  @ApiProperty({ enum: Currency })
  currency!: Currency;

  @ApiPropertyOptional()
  providerPaymentId!: string | null;

  @ApiPropertyOptional()
  failureReason!: string | null;

  @ApiPropertyOptional()
  paidAt!: Date | null;

  @ApiPropertyOptional()
  refundedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
