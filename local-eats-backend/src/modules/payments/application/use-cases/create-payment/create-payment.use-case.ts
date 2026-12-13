import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "../../ports/payment-attempt-ledger.port";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../../shared/application/unit-of-work.port";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { UUID } from "../../../../../shared/domain/value-objects/uuid.vo";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../../shared/domain/events/domain-event-publisher.port";
import { Payment } from "../../../domain/entities/payment.entity";
import { OrderStatus } from "../../../../orders/domain/enums/order-status.enum";
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from "../../ports/payment.repository.port";
import {
  ORDER_PAYMENT_READER,
  type OrderPaymentReader,
} from "../../ports/order-payment-reader.port";
import {
  ORDER_PAYMENT_WRITER,
  type OrderPaymentWriter,
} from "../../ports/order-payment-writer.port";
import { PaymentProviderSelector } from "../../services/payment-provider-selector";
import { PaymentNotFoundError } from "../../../domain/errors/payment-not-found.error";
import { PaymentAlreadyExistsError } from "../../../domain/errors/payment-already-exists.error";
import { PaymentOrderAccessDeniedError } from "../../../domain/errors/payment-order-access-denied.error";
import { OrderNotPayableError } from "../../../domain/errors/order-not-payable.error";
import type { CreatePaymentCommand } from "./create-payment.command";

@Injectable()
export class CreatePaymentUseCase {
  constructor(
    @Inject(PAYMENT_REPOSITORY)
    private readonly paymentRepository: PaymentRepository,
    @Inject(ORDER_PAYMENT_READER)
    private readonly orderPaymentReader: OrderPaymentReader,
    @Inject(ORDER_PAYMENT_WRITER)
    private readonly orderPaymentWriter: OrderPaymentWriter,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly eventPublisher: DomainEventPublisher,
    private readonly providerSelector: PaymentProviderSelector,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly attempts: PaymentAttemptLedger,
  ) {}

  async execute(command: CreatePaymentCommand): Promise<void> {
    return this.unitOfWork.run(async () => {
      await this.attempts.lockOrder(command.orderId);
      const orderInfo = await this.orderPaymentReader.getOrderPaymentInfo(
        command.orderId,
      );

      if (!orderInfo) {
        throw new PaymentNotFoundError();
      }

      const canAccess = await this.orderPaymentReader.canUserAccessOrderPayment(
        command.currentUserId,
        command.orderId,
      );

      if (!canAccess) {
        throw new PaymentOrderAccessDeniedError();
      }

      const payableStatuses: string[] = [
        OrderStatus.CREATED,
        OrderStatus.ACCEPTED_BY_RESTAURANT,
      ];
      if (!payableStatuses.includes(orderInfo.orderStatus)) {
        throw new OrderNotPayableError(
          `Order in status ${orderInfo.orderStatus} cannot be paid`,
        );
      }

      const existing = await this.paymentRepository.findByOrderId(
        UUID.create(command.orderId),
      );
      if (existing) {
        if (existing.status === "PENDING" && existing.provider !== "CASH") {
          const known = await this.attempts.list(existing.id.value);
          if (
            !known.length ||
            known.some((attempt) => attempt.reconciliationRequired)
          )
            throw new ConflictException(
              "Legacy payment requires provider reconciliation; a new charge cannot be created",
            );
        }
        if (["PENDING", "PAID", "REFUNDED"].includes(existing.status)) return;
        if (
          !command.idempotencyKey ||
          !(await this.attempts.open(existing, command.idempotencyKey))
        )
          return;
        existing.retry();
        await this.paymentRepository.update(existing);
        await this.orderPaymentWriter.updateOrderPaymentStatus(
          command.orderId,
          existing.status,
        );
        return;
      }

      const provider = this.providerSelector.select(orderInfo.paymentMethod);

      const payment = Payment.create({
        id: UUID.generate(),
        orderId: UUID.create(command.orderId),
        provider,
        amount: orderInfo.totalPrice,
        currency: orderInfo.currency,
      });

      await this.paymentRepository.save(payment);
      await this.attempts.open(payment, command.idempotencyKey ?? "initial");
      await this.orderPaymentWriter.updateOrderPaymentStatus(
        command.orderId,
        payment.status,
      );

      const events = payment.pullDomainEvents();
      await this.eventPublisher.publishAll(events);
    });
  }
}
