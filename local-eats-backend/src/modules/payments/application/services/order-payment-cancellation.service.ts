import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../shared/domain/events/domain-event-publisher.port";
import type { OrderPaymentCancellation } from "../../../orders/application/ports/order-payment-cancellation.port";
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from "../ports/payment.repository.port";
import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "../ports/payment-attempt-ledger.port";
@Injectable()
export class OrderPaymentCancellationService implements OrderPaymentCancellation {
  constructor(
    @Inject(PAYMENT_REPOSITORY) private readonly payments: PaymentRepository,
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly attempts: PaymentAttemptLedger,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
  ) {}
  async cancel(orderId: string): Promise<void> {
    const payment = await this.payments.findByOrderId(UUID.create(orderId));
    if (!payment) return;
    if (payment.status === "PENDING") {
      payment.cancel();
      await this.payments.update(payment);
      await this.attempts.recordStatus(payment);
      await this.events.publishAll(payment.pullDomainEvents());
    } else if (payment.status === "PAID")
      await this.attempts.requestRefund(payment.id.value);
    await this.attempts.requestOrderReconciliation(orderId);
  }
}
