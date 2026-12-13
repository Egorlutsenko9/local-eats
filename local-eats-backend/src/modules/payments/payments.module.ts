import { ORDER_PAYMENT_CANCELLATION } from "../orders/application/ports/order-payment-cancellation.port";
import { OrderPaymentCancellationService } from "./application/services/order-payment-cancellation.service";
import { Inject, OnModuleInit } from "@nestjs/common";
import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "./application/ports/payment-attempt-ledger.port";
import { PrismaPaymentAttemptLedger } from "./infrastructure/persistence/prisma-payment-attempt-ledger";
import { PaymentWorkflowWorker } from "./application/services/payment-workflow.worker";
import { InProcessDomainEventPublisher } from "../../shared/infrastructure/events/in-process-domain-event-publisher";
import { OrderStatusChangedEvent } from "../orders/domain/events/order-status-changed.event";
import { Module } from "@nestjs/common";
import { IamModule } from "../iam/iam.module";
import { PAYMENT_REPOSITORY } from "./application/ports/payment.repository.port";
import { ORDER_PAYMENT_READER } from "./application/ports/order-payment-reader.port";
import { ORDER_PAYMENT_WRITER } from "./application/ports/order-payment-writer.port";
import { PAYMENT_PROVIDER_PORT } from "./application/ports/payment-provider.port";
import { PrismaPaymentRepository } from "./infrastructure/persistence/prisma-payment.repository";
import { PrismaOrderPaymentReader } from "./infrastructure/readers/prisma-order-payment-reader";
import { PrismaOrderPaymentWriter } from "./infrastructure/readers/prisma-order-payment-writer";
import { CashPaymentProvider } from "./infrastructure/providers/cash-payment.provider";
import { MockCardPaymentProvider } from "./infrastructure/providers/mock-card-payment.provider";
import { PaymentProviderSelector } from "./application/services/payment-provider-selector";
import { CreatePaymentUseCase } from "./application/use-cases/create-payment/create-payment.use-case";
import { GetPaymentByOrderUseCase } from "./application/use-cases/get-payment-by-order/get-payment-by-order.use-case";
import { MarkPaymentPaidUseCase } from "./application/use-cases/mark-payment-paid/mark-payment-paid.use-case";
import { MarkPaymentFailedUseCase } from "./application/use-cases/mark-payment-failed/mark-payment-failed.use-case";
import { RefundPaymentUseCase } from "./application/use-cases/refund-payment/refund-payment.use-case";
import { CancelPaymentUseCase } from "./application/use-cases/cancel-payment/cancel-payment.use-case";
import { HandlePaymentWebhookUseCase } from "./application/use-cases/handle-payment-webhook/handle-payment-webhook.use-case";
import { PaymentsController } from "./presentation/http/payments.controller";
import { AdminPaymentsController } from "./presentation/http/admin-payments.controller";
import { PaymentWebhooksController } from "./presentation/http/payment-webhooks.controller";

@Module({
  imports: [IamModule],
  controllers: [
    PaymentsController,
    AdminPaymentsController,
    PaymentWebhooksController,
  ],
  exports: [ORDER_PAYMENT_READER, ORDER_PAYMENT_CANCELLATION],
  providers: [
    {
      provide: ORDER_PAYMENT_CANCELLATION,
      useClass: OrderPaymentCancellationService,
    },
    { provide: PAYMENT_ATTEMPT_LEDGER, useClass: PrismaPaymentAttemptLedger },
    PaymentWorkflowWorker,
    { provide: PAYMENT_REPOSITORY, useClass: PrismaPaymentRepository },
    { provide: ORDER_PAYMENT_READER, useClass: PrismaOrderPaymentReader },
    { provide: ORDER_PAYMENT_WRITER, useClass: PrismaOrderPaymentWriter },
    {
      provide: PAYMENT_PROVIDER_PORT,
      useFactory: (
        cash: CashPaymentProvider,
        mock: MockCardPaymentProvider,
      ) => [cash, mock],
      inject: [CashPaymentProvider, MockCardPaymentProvider],
    },
    CashPaymentProvider,
    MockCardPaymentProvider,
    PaymentProviderSelector,
    CreatePaymentUseCase,
    GetPaymentByOrderUseCase,
    MarkPaymentPaidUseCase,
    MarkPaymentFailedUseCase,
    RefundPaymentUseCase,
    CancelPaymentUseCase,
    HandlePaymentWebhookUseCase,
  ],
})
export class PaymentsModule implements OnModuleInit {
  constructor(
    private readonly publisher: InProcessDomainEventPublisher,
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly attempts: PaymentAttemptLedger,
  ) {}
  onModuleInit(): void {
    this.publisher.subscribe(
      OrderStatusChangedEvent,
      async (event) => {
        if (["CANCELLED", "REJECTED_BY_RESTAURANT"].includes(event.newStatus))
          await this.attempts.requestOrderReconciliation(event.orderId);
      },
      "payments.terminalOrderReconciliation",
    );
  }
}
