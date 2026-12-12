import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, timingSafeEqual } from "crypto";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import { PaymentProvider } from "../../domain/enums/payment-provider.enum";
import { PaymentStatus } from "../../domain/enums/payment-status.enum";
import type {
  PaymentProviderPort,
  CreatePaymentInput,
  CreatePaymentOutput,
  ParsedWebhookResult,
} from "../../application/ports/payment-provider.port";
import { PaymentProviderCallbackInvalidError } from "../../domain/errors/payment-provider-callback-invalid.error";
export function mockCallbackSignature(
  payload: Record<string, unknown>,
  secret: string,
): string {
  const fields = [
    "eventId",
    "paymentId",
    "attemptId",
    "providerPaymentId",
    "status",
    "amount",
    "currency",
    "failureReason",
  ];
  return createHmac("sha256", secret)
    .update(JSON.stringify(fields.map((k) => payload[k] ?? null)))
    .digest("hex");
}
@Injectable()
export class MockCardPaymentProvider implements PaymentProviderPort {
  readonly providerName = PaymentProvider.MOCK;
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}
  private secret(): string {
    const secret = this.config.get<string>("MOCK_PAYMENT_WEBHOOK_SECRET");
    if (
      this.config.get("MOCK_PAYMENTS_ENABLED") !== "true" ||
      !secret ||
      secret.length < 32
    )
      throw new PaymentProviderCallbackInvalidError(
        "MOCK payments require explicit configuration",
      );
    return secret;
  }
  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentOutput> {
    this.secret();
    const id = `mock_${input.attemptId}`;
    await this.prisma.mockProviderTransaction.upsert({
      where: { id },
      update: {},
      create: {
        id,
        attemptId: input.attemptId,
        paymentId: input.paymentId,
        amount: input.amount,
        currency: input.currency as never,
      },
    });
    return { providerPaymentId: id };
  }
  parseWebhook(payload: Record<string, unknown>): ParsedWebhookResult {
    const secret = this.secret();
    const signature = payload.signature;
    const expected = mockCallbackSignature(payload, secret);
    if (
      typeof signature !== "string" ||
      !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(
        Buffer.from(signature, "hex"),
        Buffer.from(expected, "hex"),
      )
    ) {
      throw new PaymentProviderCallbackInvalidError(
        "Invalid MOCK callback signature",
      );
    }
    for (const field of [
      "eventId",
      "paymentId",
      "attemptId",
      "providerPaymentId",
      "currency",
    ]) {
      if (typeof payload[field] !== "string" || !payload[field])
        throw new PaymentProviderCallbackInvalidError(`Missing ${field}`);
    }
    if (
      !Number.isFinite(payload.amount) ||
      Number(payload.amount) <= 0 ||
      !["PAID", "FAILED"].includes(String(payload.status))
    )
      throw new PaymentProviderCallbackInvalidError(
        "Invalid callback settlement",
      );
    return {
      eventId: payload.eventId as string,
      paymentId: payload.paymentId as string,
      attemptId: payload.attemptId as string,
      providerPaymentId: payload.providerPaymentId as string,
      status: payload.status as PaymentStatus.PAID | PaymentStatus.FAILED,
      amount: Number(payload.amount),
      currency: payload.currency as string,
      failureReason:
        typeof payload.failureReason === "string"
          ? payload.failureReason
          : null,
    };
  }
  async refund(
    input: CreatePaymentInput & { providerPaymentId: string | null },
  ): Promise<{ settled: boolean }> {
    this.secret();
    const transaction = await this.prisma.mockProviderTransaction.findUnique({
      where: { attemptId: input.attemptId },
    });
    if (
      !transaction ||
      transaction.id !== input.providerPaymentId ||
      transaction.paymentId !== input.paymentId ||
      Number(transaction.amount) !== input.amount ||
      transaction.currency !== input.currency ||
      !["PAID", "REFUNDED"].includes(transaction.status)
    )
      throw new Error("MOCK settlement not confirmed");
    await this.prisma.mockProviderTransaction.update({
      where: { id: transaction.id },
      data: { status: "REFUNDED" },
    });
    return { settled: true };
  }
  async reconcile(
    input: CreatePaymentInput & { providerPaymentId: string | null },
  ): Promise<ParsedWebhookResult | null> {
    this.secret();
    const row = await this.prisma.mockProviderTransaction.findUnique({
      where: { attemptId: input.attemptId },
    });
    if (!row || !["PAID", "FAILED"].includes(row.status)) return null;
    return {
      eventId: `reconcile_${row.id}_${row.status}`,
      paymentId: input.paymentId,
      attemptId: input.attemptId,
      providerPaymentId: row.id,
      status: row.status as PaymentStatus.PAID | PaymentStatus.FAILED,
      amount: Number(row.amount),
      currency: row.currency,
      failureReason: null,
    };
  }
}
