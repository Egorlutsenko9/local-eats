import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "../../ports/payment-attempt-ledger.port";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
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
import { PaymentNotFoundError } from "../../../domain/errors/payment-not-found.error";
import type { RefundPaymentCommand } from "./refund-payment.command";

@Injectable()
export class RefundPaymentUseCase {
  constructor(
    @Inject(PAYMENT_REPOSITORY)
    private readonly paymentRepository: PaymentRepository,
    @Inject(ORDER_PAYMENT_WRITER)
    private readonly orderPaymentWriter: OrderPaymentWriter,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly attempts: PaymentAttemptLedger,
  ) {}

  async execute(command: RefundPaymentCommand): Promise<void> {
    return this.unitOfWork.run(async () => {
      const payment = await this.paymentRepository.findById(
        UUID.create(command.paymentId),
      );

      if (!payment) {
        throw new PaymentNotFoundError();
      }

      if (payment.status !== "PAID" && payment.status !== "REFUNDED")
        throw new Error("Payment is not refundable");
      await this.attempts.requestRefund(payment.id.value);
      return;
    });
  }
}
