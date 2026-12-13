import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from "../../ports/payment.repository.port";
import {
  ORDER_PAYMENT_WRITER,
  type OrderPaymentWriter,
} from "../../ports/order-payment-writer.port";
import {
  ORDER_PAYMENT_READER,
  type OrderPaymentReader,
} from "../../ports/order-payment-reader.port";
import {
  PAYMENT_PROVIDER_PORT,
  type PaymentProviderPort,
  type ParsedWebhookResult,
} from "../../ports/payment-provider.port";
import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "../../ports/payment-attempt-ledger.port";
import { PaymentStatus } from "../../../domain/enums/payment-status.enum";
import { PaymentNotFoundError } from "../../../domain/errors/payment-not-found.error";
import { PaymentProviderCallbackInvalidError } from "../../../domain/errors/payment-provider-callback-invalid.error";
import type { HandlePaymentWebhookCommand } from "./handle-payment-webhook.command";
@Injectable()
export class HandlePaymentWebhookUseCase {
  constructor(
    @Inject(PAYMENT_REPOSITORY)
    private readonly paymentRepository: PaymentRepository,
    @Inject(ORDER_PAYMENT_WRITER)
    private readonly orderPaymentWriter: OrderPaymentWriter,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(PAYMENT_PROVIDER_PORT)
    private readonly providers: PaymentProviderPort[],
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly attempts: PaymentAttemptLedger,
    @Inject(ORDER_PAYMENT_READER) private readonly orders: OrderPaymentReader,
  ) {}
  async execute(command: HandlePaymentWebhookCommand): Promise<void> {
    const provider = this.providers.find(
      (p) => p.providerName === command.provider,
    );
    if (!provider)
      throw new PaymentProviderCallbackInvalidError("Unknown provider");
    let callback: ParsedWebhookResult;
    try {
      callback = provider.parseWebhook(command.payload);
    } catch {
      throw new PaymentProviderCallbackInvalidError(
        "Invalid provider callback",
      );
    }
    return this.executeVerified(provider.providerName, callback);
  }
  /** Internal reconciliation entry point. Never exposed as an unsigned transport endpoint. */
  async executeVerified(
    provider: string,
    callback: ParsedWebhookResult,
  ): Promise<void> {
    return this.unitOfWork.run(async () => {
      const payment = await this.paymentRepository.findById(
        UUID.create(callback.paymentId),
      );
      if (!payment) throw new PaymentNotFoundError();
      if (payment.provider !== provider)
        throw new PaymentProviderCallbackInvalidError(
          "Payment provider mismatch",
        );
      if (!(await this.attempts.validateCallback(payment, callback))) return;
      if (
        payment.status === callback.status &&
        payment.providerPaymentId === callback.providerPaymentId
      )
        return;
      const cancelled = payment.status === PaymentStatus.CANCELLED;
      if (callback.status === PaymentStatus.PAID)
        payment.markPaid(callback.providerPaymentId, undefined, true);
      else
        payment.markFailed(
          callback.failureReason ?? "Provider reported failure",
        );
      await this.paymentRepository.update(payment);
      await this.orderPaymentWriter.updateOrderPaymentStatus(
        payment.orderId.value,
        cancelled && callback.status === PaymentStatus.PAID
          ? PaymentStatus.CANCELLED
          : payment.status,
      );
      const order = await this.orders.getOrderPaymentInfo(
        payment.orderId.value,
      );
      if (
        payment.status === PaymentStatus.PAID &&
        (cancelled ||
          (order &&
            ["CANCELLED", "REJECTED_BY_RESTAURANT"].includes(
              order.orderStatus,
            )))
      ) {
        await this.attempts.requestRefund(payment.id.value);
      }
      await this.eventPublisher.publishAll(payment.pullDomainEvents());
    });
  }
}
