import {
  ConflictException,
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
import { CLOCK, type Clock } from "../../../../shared/application/clock.port";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../shared/domain/events/domain-event-publisher.port";
import {
  ORDER_REPOSITORY,
  type OrderRepository,
} from "../ports/order.repository.port";
import {
  ORDER_PAYMENT_CANCELLATION,
  type OrderPaymentCancellation,
} from "../ports/order-payment-cancellation.port";
import { OrderStatusChangedEvent } from "../../domain/events/order-status-changed.event";
import { OrderStatus } from "../../domain/enums/order-status.enum";
@Injectable()
export class RestaurantDeadlineWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  private readonly log = new Logger(RestaurantDeadlineWorker.name);
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
    @Inject(ORDER_PAYMENT_CANCELLATION)
    private readonly payments: OrderPaymentCancellation,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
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
  async tick(): Promise<void> {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      const now = this.clock.now();
      for (const candidate of await this.orders.findExpiredDecisions(
        now,
        100,
      )) {
        if (this.stopping) break;
        try {
          await this.uow.run(async () => {
            const order = await this.orders.findById(candidate.id);
            if (
              !order ||
              order.status !== OrderStatus.CREATED ||
              !order.restaurantDecisionDeadlineAt ||
              order.restaurantDecisionDeadlineAt > now
            )
              return;
            order.expireRestaurantDecision(now);
            await this.orders.saveWithHistory(order, {
              status: OrderStatus.CANCELLED,
              changedByUserId: null,
              comment: "RESTAURANT_TIMEOUT",
            });
            await this.payments.cancel(order.id.value);
            await this.events.publishAll([
              new OrderStatusChangedEvent(
                order.id.value,
                order.publicCode,
                order.customerId.value,
                order.restaurantId.value,
                OrderStatus.CREATED,
                OrderStatus.CANCELLED,
                "system",
              ),
            ]);
          });
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
        }
      }
    } finally {
      this.running = false;
    }
  }
}
