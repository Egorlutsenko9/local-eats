import { ConflictException, Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { Payment } from "../../domain/entities/payment.entity";
import type {
  PaymentAttemptLedger,
  PaymentOperation,
} from "../../application/ports/payment-attempt-ledger.port";
import type { ParsedWebhookResult } from "../../application/ports/payment-provider.port";
import { PaymentProviderCallbackInvalidError } from "../../domain/errors/payment-provider-callback-invalid.error";

@Injectable()
export class PrismaPaymentAttemptLedger implements PaymentAttemptLedger {
  constructor(private readonly prisma: PrismaService) {}
  async list(paymentId: string) {
    const rows = await this.prisma.paymentAttempt.findMany({
      where: { paymentId },
      include: { payment: { select: { provider: true } } },
      orderBy: { createdAt: "desc" },
    });
    return Promise.all(
      rows.map(async (row) => ({
        reconciliationRequired:
          row.idempotencyKey === "legacy-import-v1" &&
          row.payment.provider !== "CASH" &&
          (row.payment.provider !== "MOCK" ||
            !row.providerPaymentId ||
            !(await this.prisma.mockProviderTransaction.findUnique({
              where: { attemptId: row.id },
            }))),
        id: row.id,
        status: row.status,
        providerPaymentId: row.providerPaymentId,
        amount: Number(row.amount),
        currency: row.currency,
        expiresAt: row.expiresAt,
        createdAt: row.createdAt,
        refundPending:
          (await this.prisma.paymentOperation.count({
            where: { attemptId: row.id, kind: "REFUND", completedAt: null },
          })) > 0,
      })),
    );
  }
  async lockOrder(orderId: string): Promise<void> {
    await this.prisma
      .$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
  }
  async open(payment: Payment, idempotencyKey: string): Promise<boolean> {
    const prior = await this.prisma.paymentAttempt.findUnique({
      where: {
        paymentId_idempotencyKey: {
          paymentId: payment.id.value,
          idempotencyKey,
        },
      },
    });
    if (prior) return false;
    const attempt = await this.prisma.paymentAttempt.create({
      data: {
        paymentId: payment.id.value,
        idempotencyKey,
        amount: payment.amount,
        currency: payment.currency,
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    await this.prisma.paymentOperation.create({
      data: { attemptId: attempt.id, kind: "CREATE" },
    });
    return true;
  }
  async validateCallback(
    payment: Payment,
    callback: ParsedWebhookResult,
  ): Promise<boolean> {
    // Serialize callbacks for this payment; the enclosing application UoW owns this lock.
    await this.prisma
      .$queryRaw`SELECT id FROM payments WHERE id = ${payment.id.value} FOR UPDATE`;
    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: callback.attemptId },
    });
    if (
      !attempt ||
      attempt.paymentId !== payment.id.value ||
      Number(attempt.amount) !== callback.amount ||
      attempt.currency !== callback.currency ||
      !attempt.providerPaymentId ||
      attempt.providerPaymentId !== callback.providerPaymentId
    ) {
      throw new PaymentProviderCallbackInvalidError(
        "Callback amount, currency, or attempt identity does not match",
      );
    }
    const duplicate = await this.prisma.paymentCallback.findUnique({
      where: { eventId: callback.eventId },
    });
    if (duplicate) {
      if (
        duplicate.attemptId !== attempt.id ||
        duplicate.status !== callback.status
      )
        throw new PaymentProviderCallbackInvalidError(
          "Callback event ID reused",
        );
      return false;
    }
    if (attempt.status === "REFUNDED") {
      await this.prisma.paymentCallback.create({
        data: {
          eventId: callback.eventId,
          attemptId: attempt.id,
          status: callback.status,
        },
      });
      return false;
    }
    if (attempt.status === "PAID" && callback.status !== "PAID")
      throw new ConflictException("Payment attempt already settled");
    if (payment.provider === "MOCK") {
      const transaction = await this.prisma.mockProviderTransaction.findUnique({
        where: { attemptId: attempt.id },
      });
      if (
        !transaction ||
        transaction.id !== callback.providerPaymentId ||
        transaction.paymentId !== payment.id.value ||
        Number(transaction.amount) !== callback.amount ||
        transaction.currency !== callback.currency
      )
        throw new PaymentProviderCallbackInvalidError(
          "MOCK transaction identity does not match",
        );
      // A verified provider settlement updates the durable simulator fact before compensation.
      if (transaction.status !== "REFUNDED")
        await this.prisma.mockProviderTransaction.update({
          where: { id: transaction.id },
          data: { status: callback.status },
        });
    }
    const latest = await this.prisma.paymentAttempt.findFirst({
      where: { paymentId: payment.id.value },
      orderBy: { createdAt: "desc" },
    });
    if (latest?.id !== attempt.id) {
      // A late success from an older attempt must be compensated independently.
      if (callback.status === "PAID") {
        await this.prisma.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: "PAID" },
        });
        await this.prisma.paymentOperation.upsert({
          where: { attemptId_kind: { attemptId: attempt.id, kind: "REFUND" } },
          create: { attemptId: attempt.id, kind: "REFUND" },
          update: {},
        });
      }
      await this.prisma.paymentCallback.create({
        data: {
          eventId: callback.eventId,
          attemptId: attempt.id,
          status: callback.status,
        },
      });
      return false;
    }
    if (attempt.status === callback.status) {
      await this.prisma.paymentCallback.create({
        data: {
          eventId: callback.eventId,
          attemptId: attempt.id,
          status: callback.status,
        },
      });
      return false;
    }
    if (attempt.status === "PAID" && callback.status !== "PAID")
      throw new ConflictException("Payment attempt already settled");
    await this.prisma.paymentAttempt.update({
      where: { id: attempt.id },
      data: { status: callback.status },
    });
    await this.prisma.paymentCallback.create({
      data: {
        eventId: callback.eventId,
        attemptId: attempt.id,
        status: callback.status,
      },
    });
    return true;
  }
  async recordStatus(payment: Payment): Promise<void> {
    const attempt = await this.prisma.paymentAttempt.findFirst({
      where: { paymentId: payment.id.value },
      orderBy: { createdAt: "desc" },
    });
    if (!attempt)
      throw new ConflictException(
        "Payment attempt missing; reconciliation required",
      );
    const providerPaymentId =
      payment.providerPaymentId ??
      (payment.provider === "MOCK" ? `mock_${attempt.id}` : null);
    await this.prisma.paymentAttempt.update({
      where: { id: attempt.id },
      data: { status: payment.status, providerPaymentId },
    });
    await this.prisma.paymentOperation.updateMany({
      where: { attemptId: attempt.id, kind: "CREATE" },
      data: { completedAt: new Date() },
    });
    if (payment.provider === "MOCK") {
      await this.prisma.mockProviderTransaction.upsert({
        where: { attemptId: attempt.id },
        update: { status: payment.status },
        create: {
          id: providerPaymentId!,
          attemptId: attempt.id,
          paymentId: payment.id.value,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
        },
      });
      await this.prisma.payment.update({
        where: { id: payment.id.value },
        data: { providerPaymentId, version: { increment: 1 } },
      });
    }
  }
  async finishRefund(operation: PaymentOperation): Promise<void> {
    await this.prisma.paymentAttempt.update({
      where: { id: operation.attemptId },
      data: { status: "REFUNDED" },
    });
  }
  async requestRefund(paymentId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!payment || !["CASH", "MOCK"].includes(payment.provider))
      throw new ConflictException(
        "Unsupported refund provider; reconciliation required",
      );
    const known = await this.prisma.paymentAttempt.findMany({
      where: { paymentId },
    });
    if (!known.length)
      throw new ConflictException(
        "Payment attempt missing; reconciliation required",
      );
    const attempts = known.filter((attempt) => attempt.status === "PAID");
    if (
      !attempts.length &&
      !(
        payment.status === "REFUNDED" &&
        known.some((attempt) => attempt.status === "REFUNDED")
      )
    )
      throw new ConflictException("No confirmed settlement to refund");
    for (const attempt of attempts) {
      if (payment.provider === "MOCK") {
        const fact = await this.prisma.mockProviderTransaction.findUnique({
          where: { attemptId: attempt.id },
        });
        if (
          !fact ||
          fact.id !== attempt.providerPaymentId ||
          fact.paymentId !== paymentId ||
          Number(fact.amount) !== Number(attempt.amount) ||
          fact.currency !== attempt.currency ||
          !["PAID", "REFUNDED"].includes(fact.status)
        )
          throw new ConflictException(
            "Provider settlement unavailable; reconciliation required",
          );
      }
    }
    for (const attempt of attempts)
      await this.prisma.paymentOperation.upsert({
        where: { attemptId_kind: { attemptId: attempt.id, kind: "REFUND" } },
        update: {},
        create: { attemptId: attempt.id, kind: "REFUND" },
      });
  }
  async requestOrderReconciliation(orderId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
    });
    if (!payment) return;
    const attempts = await this.prisma.paymentAttempt.findMany({
      where: { paymentId: payment.id },
    });
    if (!attempts.length)
      throw new ConflictException(
        "Payment attempt missing; reconciliation required",
      );
    for (const attempt of attempts) {
      if (attempt.status === "REFUNDED" || attempt.status === "CANCELLED")
        continue;
      const kind = attempt.status === "PAID" ? "REFUND" : "RECONCILE";
      await this.prisma.paymentOperation.upsert({
        where: { attemptId_kind: { attemptId: attempt.id, kind } },
        update: { completedAt: null, availableAt: new Date() },
        create: { attemptId: attempt.id, kind },
      });
    }
  }
  async claim(now: Date): Promise<PaymentOperation | null> {
    const row = await this.prisma.paymentOperation.findFirst({
      where: {
        completedAt: null,
        availableAt: { lte: now },
        OR: [{ leasedUntil: null }, { leasedUntil: { lte: now } }],
      },
      orderBy: { availableAt: "asc" },
    });
    if (!row) return null;
    const leaseToken = randomUUID();
    const result = await this.prisma.paymentOperation.updateMany({
      where: {
        id: row.id,
        completedAt: null,
        OR: [{ leasedUntil: null }, { leasedUntil: { lte: now } }],
      },
      data: {
        leaseToken,
        leasedUntil: new Date(now.getTime() + 60_000),
        attempts: { increment: 1 },
      },
    });
    if (result.count !== 1) return null;
    const attempt = await this.prisma.paymentAttempt.findUniqueOrThrow({
      where: { id: row.attemptId },
    });
    const payment = await this.prisma.payment.findUniqueOrThrow({
      where: { id: attempt.paymentId },
    });
    return {
      id: row.id,
      attemptId: attempt.id,
      paymentId: payment.id,
      provider: payment.provider,
      providerPaymentId: attempt.providerPaymentId,
      kind: row.kind,
      leaseToken,
      amount: Number(attempt.amount),
      currency: attempt.currency,
      expiresAt: attempt.expiresAt,
    };
  }
  async complete(operation: PaymentOperation): Promise<void> {
    await this.prisma.paymentOperation.updateMany({
      where: { id: operation.id, leaseToken: operation.leaseToken },
      data: {
        completedAt: new Date(),
        leaseToken: null,
        leasedUntil: null,
        lastError: null,
      },
    });
  }
  async retry(
    operation: PaymentOperation,
    error: unknown,
    now: Date,
  ): Promise<void> {
    await this.prisma.paymentOperation.updateMany({
      where: { id: operation.id, leaseToken: operation.leaseToken },
      data: {
        availableAt: new Date(now.getTime() + 10_000),
        leaseToken: null,
        leasedUntil: null,
        lastError: String(error).slice(0, 2000),
      },
    });
  }
  async providerCreated(
    operation: PaymentOperation,
    providerPaymentId: string | null,
  ): Promise<void> {
    await this.prisma.paymentAttempt.update({
      where: { id: operation.attemptId },
      data: { providerPaymentId },
    });
    await this.prisma.payment.updateMany({
      where: { id: operation.paymentId, status: "PENDING" },
      data: { providerPaymentId, version: { increment: 1 } },
    });
    if (operation.provider !== "CASH")
      await this.prisma.paymentOperation.upsert({
        where: {
          attemptId_kind: { attemptId: operation.attemptId, kind: "RECONCILE" },
        },
        update: {},
        create: {
          attemptId: operation.attemptId,
          kind: "RECONCILE",
          availableAt: new Date(Date.now() + 30_000),
        },
      });
  }
}
