import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../shared/application/unit-of-work.port";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../shared/domain/events/domain-event-publisher.port";
import {
  PAYMENT_ATTEMPT_LEDGER,
  type PaymentAttemptLedger,
} from "../ports/payment-attempt-ledger.port";
import {
  PAYMENT_PROVIDER_PORT,
  type PaymentProviderPort,
} from "../ports/payment-provider.port";
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from "../ports/payment.repository.port";
import {
  ORDER_PAYMENT_WRITER,
  type OrderPaymentWriter,
} from "../ports/order-payment-writer.port";
import { HandlePaymentWebhookUseCase } from "../use-cases/handle-payment-webhook/handle-payment-webhook.use-case";
@Injectable()
export class PaymentWorkflowWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  private readonly log = new Logger(PaymentWorkflowWorker.name);
  constructor(
    @Inject(PAYMENT_ATTEMPT_LEDGER)
    private readonly ledger: PaymentAttemptLedger,
    @Inject(PAYMENT_PROVIDER_PORT)
    private readonly providers: PaymentProviderPort[],
    @Inject(PAYMENT_REPOSITORY) private readonly payments: PaymentRepository,
    @Inject(ORDER_PAYMENT_WRITER) private readonly orders: OrderPaymentWriter,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    private readonly callbacks: HandlePaymentWebhookUseCase,
  ) {}
  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.tick().catch((e) => this.log.error(e));
    }, 1000);
    this.timer.unref();
    void this.tick().catch((e) => this.log.error(e));
  }
  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    while (this.running)
      await new Promise((resolve) => setTimeout(resolve, 10));
  }
  async tick(now = new Date(), limit = 30): Promise<void> {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      for (let i = 0; i < limit && !this.stopping; i++) {
        const operation = await this.ledger.claim(now);
        if (!operation) break;
        try {
          const provider = this.providers.find(
            (p) => p.providerName === operation.provider,
          );
          if (!provider) throw new Error("Provider not configured");
          const payment = await this.payments.findById(
            UUID.create(operation.paymentId),
          );
          if (!payment) throw new Error("Payment missing");
          const input = {
            paymentId: operation.paymentId,
            attemptId: operation.attemptId,
            orderId: payment.orderId.value,
            providerPaymentId: operation.providerPaymentId,
            amount: operation.amount,
            currency: operation.currency,
          };
          if (operation.kind === "CREATE") {
            if (payment.status !== "PENDING") {
              await this.ledger.complete(operation);
              continue;
            }
            // Provider operation is idempotent by durable attemptId; commit its result separately.
            const result = await provider.createPayment(input);
            await this.uow.run(async () => {
              await this.ledger.providerCreated(
                operation,
                result.providerPaymentId,
              );
              await this.ledger.complete(operation);
            });
          } else if (operation.kind === "REFUND") {
            const result = await provider.refund(input);
            if (!result.settled) throw new Error("Refund is not yet confirmed");
            await this.uow.run(async () => {
              await this.ledger.finishRefund(operation);
              const current = await this.payments.findById(
                UUID.create(operation.paymentId),
              );
              if (
                current?.status === "PAID" &&
                current.providerPaymentId === operation.providerPaymentId
              ) {
                current.refund();
                await this.payments.update(current);
                await this.orders.updateOrderPaymentStatus(
                  current.orderId.value,
                  current.status,
                );
                await this.events.publishAll(current.pullDomainEvents());
              }
              await this.ledger.complete(operation);
            });
          } else if (operation.kind === "RECONCILE") {
            if (payment.status === "REFUNDED") {
              await this.ledger.complete(operation);
              continue;
            }
            const settled = await provider.reconcile(input);
            if (!settled)
              throw new Error(
                operation.expiresAt <= now
                  ? "Attempt expired; awaiting authoritative provider outcome"
                  : "Settlement pending",
              );
            await this.callbacks.executeVerified(
              provider.providerName,
              settled,
            );
            await this.ledger.complete(operation);
          } else throw new Error("Unknown payment operation");
        } catch (error) {
          await this.ledger.retry(operation, error, now);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
