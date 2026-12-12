import { PaymentProviderSelector } from "../src/modules/payments/application/services/payment-provider-selector";
import { CreatePaymentUseCase } from "../src/modules/payments/application/use-cases/create-payment/create-payment.use-case";
import { CreateOrderUseCase } from "../src/modules/orders/application/use-cases/create-order/create-order.use-case";
import { CreateOrderCommand } from "../src/modules/orders/application/use-cases/create-order/create-order.command";
import { PrismaCustomerOrderReader } from "../src/modules/orders/infrastructure/readers/prisma-customer-order-reader";
import { PrismaCatalogOrderReader } from "../src/modules/orders/infrastructure/readers/prisma-catalog-order-reader";
import { PrismaCatalogRevision } from "../src/modules/catalog/infrastructure/persistence/prisma-catalog-revision";
import { PrismaRestaurantOrderReader } from "../src/modules/orders/infrastructure/readers/prisma-restaurant-order-reader";
import { getRestaurantServiceFee } from "../src/shared/domain/pricing/restaurant-pricing";
import { PaymentMethod } from "../src/modules/orders/domain/enums/payment-method.enum";
import { MarkPaymentPaidUseCase } from "../src/modules/payments/application/use-cases/mark-payment-paid/mark-payment-paid.use-case";
import { CancelPaymentUseCase } from "../src/modules/payments/application/use-cases/cancel-payment/cancel-payment.use-case";
import { PrismaConversationRepository } from "../src/modules/communication/infrastructure/persistence/prisma-conversation.repository";
import { PrismaMessageRepository } from "../src/modules/communication/infrastructure/persistence/prisma-message.repository";
import { PrismaOrderDeliveryWriter } from "../src/modules/orders/infrastructure/writers/prisma-order-delivery-writer";
import { PrismaOrderDeliveryReader } from "../src/modules/orders/infrastructure/readers/prisma-order-delivery-reader";
import { PrismaCourierAccessReader } from "../src/modules/couriers/infrastructure/readers/prisma-courier-access-reader";
import { PrismaCourierDeliveryWriter } from "../src/modules/couriers/infrastructure/writers/prisma-courier-delivery-writer";
import { MarkOrderDeliveredUseCase } from "../src/modules/deliveries/application/use-cases/mark-order-delivered/mark-order-delivered.use-case";
import { RestaurantDeadlineWorker } from "../src/modules/orders/application/services/restaurant-deadline.worker";
import { OrderPaymentCancellationService } from "../src/modules/payments/application/services/order-payment-cancellation.service";
import { PrismaComplaintRepository } from "../src/modules/complaints/infrastructure/prisma-complaint.repository";
import { ComplaintService } from "../src/modules/complaints/application/complaint.service";
import { PrismaOrderCommunicationReader } from "../src/modules/communication/infrastructure/readers/prisma-order-communication-reader";
import { PrismaRestaurantAccessReader } from "../src/modules/restaurants/infrastructure/persistence/prisma-restaurant-access-reader";
import { PrismaReviewRepository } from "../src/modules/reviews/infrastructure/persistence/prisma-review.repository";
import { PrismaOrderReviewReader } from "../src/modules/reviews/infrastructure/readers/prisma-order-review-reader";
import { PrismaRestaurantRatingWriter } from "../src/modules/reviews/infrastructure/writers/prisma-restaurant-rating-writer";
import { CreateRestaurantReviewUseCase } from "../src/modules/reviews/application/use-cases/create-restaurant-review/create-restaurant-review.use-case";
import { PrismaPaymentRepository } from "../src/modules/payments/infrastructure/persistence/prisma-payment.repository";
import { PrismaPaymentAttemptLedger } from "../src/modules/payments/infrastructure/persistence/prisma-payment-attempt-ledger";
import { PrismaOrderPaymentWriter } from "../src/modules/payments/infrastructure/readers/prisma-order-payment-writer";
import { PrismaOrderPaymentReader } from "../src/modules/payments/infrastructure/readers/prisma-order-payment-reader";
import {
  MockCardPaymentProvider,
  mockCallbackSignature,
} from "../src/modules/payments/infrastructure/providers/mock-card-payment.provider";
import { CashPaymentProvider } from "../src/modules/payments/infrastructure/providers/cash-payment.provider";
import { PaymentWorkflowWorker } from "../src/modules/payments/application/services/payment-workflow.worker";
import { HandlePaymentWebhookUseCase } from "../src/modules/payments/application/use-cases/handle-payment-webhook/handle-payment-webhook.use-case";
import { Payment } from "../src/modules/payments/domain/entities/payment.entity";
import { PaymentProvider } from "../src/modules/payments/domain/enums/payment-provider.enum";
import { Currency } from "../src/modules/payments/domain/enums/currency.enum";
import { PrismaUnitOfWork } from "../src/shared/infrastructure/database/prisma-unit-of-work";
import { DurableDomainEventPublisher } from "../src/shared/infrastructure/events/durable-domain-event-publisher";
import { DomainEvent } from "../src/shared/domain/events/domain-event.base";
import { PrismaRecovery } from "../src/modules/iam/infrastructure/auth/prisma-recovery";
import { createHash } from "crypto";
import { PrismaSessionRepository } from "../src/modules/iam/infrastructure/persistence/prisma-session.repository";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../src/shared/infrastructure/database/prisma.service";
import { PrismaOrderRepository } from "../src/modules/orders/infrastructure/persistence/prisma-order.repository";
import { UUID } from "../src/shared/domain/value-objects/uuid.vo";
import { OrderStatus } from "../src/modules/orders/domain/enums/order-status.enum";
import { randomUUID } from "crypto";

const url = process.env.AUDIT_DATABASE_URL;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  !new URL(url).pathname.endsWith("_test")
)
  throw new Error("Set AUDIT_DATABASE_URL to the disposable audit DB only");
export const prisma = new PrismaService(
  new ConfigService({ database: { url } }),
);
export async function fixture() {
  const user = await prisma.user.create({
    data: { role: "CUSTOMER", status: "ACTIVE" },
  });
  const customer = await prisma.customerProfile.create({
    data: { userId: user.id },
  });
  const restaurant = await prisma.restaurant.create({
    data: {
      name: "Audit " + randomUUID(),
      city: "Kyiv",
      addressText: "Test",
      status: "ACTIVE",
    },
  });
  const order = await prisma.order.create({
    data: {
      publicCode: randomUUID(),
      customerId: customer.id,
      restaurantId: restaurant.id,
      paymentMethod: "CASH_ON_DELIVERY",
      currency: "UAH",
      deliveryAddressText: "Test",
      subtotalPrice: 100,
      totalPrice: 149,
      deliveryFee: 49,
    },
  });
  return { user, customer, restaurant, order };
}

const secret = "audit-only-32-character-signature-secret";
async function paymentFixture(provider = PaymentProvider.MOCK) {
  const base = await fixture();
  const repository = new PrismaPaymentRepository(prisma);
  const ledger = new PrismaPaymentAttemptLedger(prisma);
  const orders = new PrismaOrderPaymentWriter(prisma);
  const reader = new PrismaOrderPaymentReader(prisma);
  const events = new DurableDomainEventPublisher(prisma);
  const uow = new PrismaUnitOfWork(prisma);
  const mock = new MockCardPaymentProvider(
    new ConfigService({
      MOCK_PAYMENTS_ENABLED: "true",
      MOCK_PAYMENT_WEBHOOK_SECRET: secret,
    }),
    prisma,
  );
  const providers = [mock, new CashPaymentProvider()];
  const callbacks = new HandlePaymentWebhookUseCase(
    repository,
    orders,
    events,
    providers,
    uow,
    ledger,
    reader,
  );
  const worker = new PaymentWorkflowWorker(
    ledger,
    providers,
    repository,
    orders,
    events,
    uow,
    callbacks,
  );
  const payment = Payment.create({
    id: UUID.generate(),
    orderId: UUID.create(base.order.id),
    provider,
    amount: 149,
    currency: Currency.UAH,
  });
  await uow.run(async () => {
    await repository.save(payment);
    await ledger.open(payment, "first");
  });
  await worker.tick();
  const attempt = await prisma.paymentAttempt.findFirstOrThrow({
    where: { paymentId: payment.id.value },
  });
  const payload = {
    eventId: randomUUID(),
    paymentId: payment.id.value,
    attemptId: attempt.id,
    providerPaymentId: attempt.providerPaymentId,
    status: "PAID",
    amount: 149,
    currency: "UAH",
  };
  return {
    ...base,
    repository,
    ledger,
    orders,
    reader,
    events,
    uow,
    mock,
    providers,
    callbacks,
    worker,
    payment,
    attempt,
    payload: { ...payload, signature: mockCallbackSignature(payload, secret) },
  };
}

describe("Audit real PostgreSQL persistence regressions", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  it("rejects a stale restaurant decision after customer cancellation without adding false history", async () => {
    const { order, user } = await fixture();
    const repository = new PrismaOrderRepository(prisma);
    const customerCopy = (await repository.findById(UUID.create(order.id)))!;
    const managerCopy = (await repository.findById(UUID.create(order.id)))!;
    customerCopy.cancelByCustomer(order.customerId);
    await repository.saveWithHistory(customerCopy, {
      status: OrderStatus.CANCELLED,
      changedByUserId: user.id,
      comment: null,
    });
    managerCopy.acceptByRestaurant();
    await expect(
      repository.saveWithHistory(managerCopy, {
        status: OrderStatus.ACCEPTED_BY_RESTAURANT,
        changedByUserId: user.id,
        comment: null,
      }),
    ).rejects.toThrow();
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
    ).toBe("CANCELLED");
    expect(
      await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });

  it("rolls back state and its durable events when orchestration fails", async () => {
    const { order } = await fixture();
    const publisher = new DurableDomainEventPublisher(prisma);
    class AuditAtomic extends DomainEvent {
      constructor() {
        super();
      }
    }
    const event = new AuditAtomic();
    await expect(
      new PrismaUnitOfWork(prisma).run(async () => {
        await prisma.order.update({
          where: { id: order.id },
          data: { status: "CANCELLED" },
        });
        await publisher.publishAll([event]);
        throw new Error("after writes");
      }),
    ).rejects.toThrow("after writes");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
    ).toBe("CREATED");
    expect(
      await prisma.outboxEvent.findUnique({ where: { id: event.eventId } }),
    ).toBeNull();
  });
  it("keeps native repository array transactions atomic without an outer UoW", async () => {
    const { order } = await fixture();
    const repository = new PrismaOrderRepository(prisma);
    const entity = (await repository.findById(UUID.create(order.id)))!;
    await prisma.order.delete({ where: { id: order.id } });
    await expect(
      repository.createWithItems(entity, {
        status: OrderStatus.CREATED,
        changedByUserId: randomUUID(),
        comment: null,
      }),
    ).rejects.toThrow();
    expect(
      await prisma.order.findUnique({ where: { id: order.id } }),
    ).toBeNull();
  });
  it("retries after restart without duplicating a completed handler and revives Date payloads", async () => {
    const { user } = await fixture();
    class AuditRetry extends DomainEvent {
      constructor(readonly userId: string) {
        super();
      }
    }
    const event = new AuditRetry(user.id);
    const first = new DurableDomainEventPublisher(prisma);
    const notify = async (e: AuditRetry) => {
      expect(e.occurredAt).toBeInstanceOf(Date);
      await prisma.notification.create({
        data: {
          userId: e.userId,
          type: "SYSTEM",
          title: event.eventId,
          body: "once",
        },
      });
    };
    first.subscribe(AuditRetry, notify, "audit.notify");
    first.subscribe(
      AuditRetry,
      async () => {
        throw new Error("temporarily down");
      },
      "audit.second",
    );
    await first.publishAll([event]);
    await first.drain();
    expect(
      (
        await prisma.outboxEvent.findUniqueOrThrow({
          where: { id: event.eventId },
        })
      ).deliveredAt,
    ).toBeNull();
    const restarted = new DurableDomainEventPublisher(prisma);
    restarted.subscribe(AuditRetry, notify, "audit.notify");
    restarted.subscribe(AuditRetry, async () => {}, "audit.second");
    await restarted.drain(50, new Date(Date.now() + 120_000));
    expect(
      await prisma.notification.count({ where: { title: event.eventId } }),
    ).toBe(1);
    expect(
      (
        await prisma.outboxEvent.findUniqueOrThrow({
          where: { id: event.eventId },
        })
      ).deliveredAt,
    ).not.toBeNull();
  });
  it("rolls handler DB effects back when it fails before its receipt", async () => {
    const { user } = await fixture();
    class AuditFailedHandler extends DomainEvent {
      constructor() {
        super();
      }
    }
    const event = new AuditFailedHandler();
    const publisher = new DurableDomainEventPublisher(prisma);
    publisher.subscribe(
      AuditFailedHandler,
      async () => {
        await prisma.notification.create({
          data: {
            userId: user.id,
            type: "SYSTEM",
            title: event.eventId,
            body: "rollback",
          },
        });
        throw new Error("before ack");
      },
      "audit.failure",
    );
    await publisher.publishAll([event]);
    await publisher.drain();
    expect(
      await prisma.notification.count({ where: { title: event.eventId } }),
    ).toBe(0);
    expect(
      await prisma.outboxReceipt.count({ where: { eventId: event.eventId } }),
    ).toBe(0);
  });
  it("consumes one recovery token once and revokes every session atomically", async () => {
    const { user } = await fixture();
    const token = randomUUID();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.recoveryToken.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const recovery = new PrismaRecovery(prisma, new ConfigService());
    const results = await Promise.allSettled([
      recovery.consume(token, "new-password-hash", new Date()),
      recovery.consume(token, "other-hash", new Date()),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      await prisma.userSession.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ).toBe(0);
  });
  it("rejects recovery after account blocking without consuming the token or changing password", async () => {
    const { user } = await fixture();
    const token = randomUUID();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.recoveryToken.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { status: "BLOCKED" },
    });
    await expect(
      new PrismaRecovery(prisma, new ConfigService()).consume(
        token,
        "attacker",
        new Date(),
      ),
    ).rejects.toThrow();
    expect(
      (await prisma.recoveryToken.findUniqueOrThrow({ where: { tokenHash } }))
        .consumedAt,
    ).toBeNull();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } }))
        .passwordHash,
    ).toBeNull();
  });
  it("allows only one concurrent refresh rotation", async () => {
    const { user } = await fixture();
    const hash = randomUUID();
    await prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: hash,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const sessions = new PrismaSessionRepository(prisma);
    const results = await Promise.allSettled([
      sessions.rotateRefreshTokenHash(
        hash,
        randomUUID(),
        new Date(Date.now() + 60_000),
        new Date(),
      ),
      sessions.rotateRefreshTokenHash(
        hash,
        randomUUID(),
        new Date(Date.now() + 60_000),
        new Date(),
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rejects unsigned and amount-mismatched callbacks and cannot spoof CASH through MOCK", async () => {
    const flow = await paymentFixture();
    await expect(
      flow.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: { ...flow.payload, signature: "" },
      }),
    ).rejects.toThrow();
    const altered = { ...flow.payload, amount: 1 };
    altered.signature = mockCallbackSignature(altered, secret);
    await expect(
      flow.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: altered,
      }),
    ).rejects.toThrow();
    const cash = await paymentFixture(PaymentProvider.CASH);
    const spoofed = { ...cash.payload, providerPaymentId: "mock_fake" };
    spoofed.signature = mockCallbackSignature(spoofed, secret);
    await expect(
      cash.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: spoofed,
      }),
    ).rejects.toThrow();
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: cash.payment.id.value },
        })
      ).status,
    ).toBe("PENDING");
  });
  it("acknowledges concurrent duplicate callbacks with exactly one paid event and coherent projections", async () => {
    const f = await paymentFixture();
    await Promise.all([
      f.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: f.payload,
      }),
      f.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: f.payload,
      }),
    ]);
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: f.payment.id.value },
        })
      ).status,
    ).toBe("PAID");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: f.order.id } }))
        .paymentStatus,
    ).toBe("PAID");
    expect(
      await prisma.paymentCallback.count({
        where: { attemptId: f.attempt.id },
      }),
    ).toBe(1);
    expect(
      await prisma.outboxEvent.count({
        where: {
          type: "PaymentPaidEvent",
          payload: { path: ["paymentId"], equals: f.payment.id.value },
        },
      }),
    ).toBe(1);
  });
  it("rolls Payment back if the Order projection fails, then succeeds on callback retry", async () => {
    const f = await paymentFixture();
    const failed = new HandlePaymentWebhookUseCase(
      f.repository,
      {
        updateOrderPaymentStatus: async () => {
          throw new Error("projection unavailable");
        },
      },
      f.events,
      f.providers,
      f.uow,
      f.ledger,
      f.reader,
    );
    await expect(
      failed.execute({ provider: PaymentProvider.MOCK, payload: f.payload }),
    ).rejects.toThrow("projection unavailable");
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: f.payment.id.value },
        })
      ).status,
    ).toBe("PENDING");
    expect(
      await prisma.paymentCallback.count({
        where: { attemptId: f.attempt.id },
      }),
    ).toBe(0);
    await f.callbacks.execute({
      provider: PaymentProvider.MOCK,
      payload: f.payload,
    });
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: f.order.id } }))
        .paymentStatus,
    ).toBe("PAID");
  });
  it("compensates late cancelled-order success and retries refund provider failure without false settlement", async () => {
    const f = await paymentFixture();
    await prisma.order.update({
      where: { id: f.order.id },
      data: { status: "CANCELLED", paymentStatus: "CANCELLED" },
    });
    await f.callbacks.execute({
      provider: PaymentProvider.MOCK,
      payload: f.payload,
    });
    const failingProvider = Object.create(f.mock) as MockCardPaymentProvider;
    failingProvider.refund = async () => {
      throw new Error("provider unavailable");
    };
    const failedWorker = new PaymentWorkflowWorker(
      f.ledger,
      [failingProvider],
      f.repository,
      f.orders,
      f.events,
      f.uow,
      f.callbacks,
    );
    await failedWorker.tick();
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: f.payment.id.value },
        })
      ).status,
    ).toBe("PAID");
    expect(
      (
        await prisma.paymentOperation.findUniqueOrThrow({
          where: {
            attemptId_kind: { attemptId: f.attempt.id, kind: "REFUND" },
          },
        })
      ).completedAt,
    ).toBeNull();
    await f.worker.tick(new Date(Date.now() + 120_000));
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: f.payment.id.value },
        })
      ).status,
    ).toBe("REFUNDED");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: f.order.id } }))
        .status,
    ).toBe("CANCELLED");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: f.order.id } }))
        .paymentStatus,
    ).toBe("REFUNDED");
  });

  it("atomically reserves capacity for only one of two orders and completes a delivery once", async () => {
    const a = await fixture(),
      b = await fixture();
    const user = await prisma.user.create({ data: { role: "COURIER" } });
    const courier = await prisma.courierProfile.create({
      data: {
        userId: user.id,
        verificationStatus: "VERIFIED",
        profileStatus: "ACTIVE",
        availabilityStatus: "ONLINE",
      },
    });
    await prisma.order.updateMany({
      where: { id: { in: [a.order.id, b.order.id] } },
      data: { status: "READY_FOR_PICKUP" },
    });
    const events = new DurableDomainEventPublisher(prisma);
    const writer = new PrismaOrderDeliveryWriter(prisma, events);
    const claims = await Promise.allSettled([
      writer.assignCourier(a.order.id, courier.id, user.id),
      writer.assignCourier(b.order.id, courier.id, user.id),
    ]);
    expect(
      claims.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      await prisma.order.count({
        where: { courierId: courier.id, status: "ASSIGNED_TO_COURIER" },
      }),
    ).toBe(1);
    // A stale or malicious ONLINE toggle cannot bypass the schema's capacity invariant.
    await prisma.courierProfile.update({
      where: { id: courier.id },
      data: { availabilityStatus: "ONLINE" },
    });
    const active = await prisma.order.findFirstOrThrow({
      where: { courierId: courier.id, status: "ASSIGNED_TO_COURIER" },
    });
    const unclaimed = active.id === a.order.id ? b.order.id : a.order.id;
    await expect(
      writer.assignCourier(unclaimed, courier.id, user.id),
    ).rejects.toThrow();
    await writer.markPickedUp(active.id, user.id);
    await writer.startDelivering(active.id, user.id);
    const complete = new MarkOrderDeliveredUseCase(
      new PrismaOrderDeliveryReader(prisma),
      writer,
      new PrismaCourierAccessReader(prisma),
      new PrismaCourierDeliveryWriter(prisma),
      events,
      new PrismaUnitOfWork(prisma),
    );
    const results = await Promise.allSettled([
      complete.execute({ currentUserId: user.id, orderId: active.id }),
      complete.execute({ currentUserId: user.id, orderId: active.id }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      (
        await prisma.courierProfile.findUniqueOrThrow({
          where: { id: courier.id },
        })
      ).completedDeliveriesCount,
    ).toBe(1);
    expect(
      await prisma.orderStatusHistory.count({
        where: { orderId: active.id, status: "DELIVERED" },
      }),
    ).toBe(1);
  });
  it("times out a persisted restaurant decision once using an injected clock and cancels its payment", async () => {
    const f = await paymentFixture();
    const now = new Date(Date.now() + 20 * 60_000);
    const repository = new PrismaOrderRepository(prisma);
    const worker = new RestaurantDeadlineWorker(
      repository,
      new OrderPaymentCancellationService(f.repository, f.ledger, f.events),
      f.events,
      f.uow,
      { now: () => now },
    );
    await Promise.all([worker.tick(), worker.tick()]);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: f.order.id },
    });
    expect(order.status).toBe("CANCELLED");
    expect(order.cancellationReason).toBe("RESTAURANT_TIMEOUT");
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: f.payment.id.value },
        })
      ).status,
    ).toBe("CANCELLED");
    expect(
      await prisma.orderStatusHistory.count({
        where: { orderId: f.order.id, comment: "RESTAURANT_TIMEOUT" },
      }),
    ).toBe(1);
  });
  it("persists complaint lifecycle, rejects stale commands and returns stored idempotent outcomes", async () => {
    const f = await fixture();
    const repository = new PrismaComplaintRepository(prisma);
    const service = new ComplaintService(
      repository,
      new PrismaRestaurantAccessReader(prisma),
      new PrismaOrderCommunicationReader(prisma),
      new PrismaUnitOfWork(prisma),
      { now: () => new Date() },
      new DurableDomainEventPublisher(prisma),
    );
    const owner = { userId: f.user.id, role: "CUSTOMER" };
    const admin = {
      userId: (await prisma.user.create({ data: { role: "ADMIN" } })).id,
      role: "ADMIN",
    };
    const complaint = await service.register(owner, {
      orderId: f.order.id,
      description: "Food was cold",
      registrationKey: randomUUID(),
    });
    await expect(
      service.act(admin, complaint.id, {
        action: "RESOLVE",
        expectedVersion: 0,
        reason: "Premature",
        commandKey: randomUUID(),
      }),
    ).rejects.toThrow();
    const input = {
      action: "START_REVIEW" as const,
      expectedVersion: 0,
      reason: "",
      commandKey: randomUUID(),
    };
    const [reviewed, duplicate] = await Promise.all([
      service.act(admin, complaint.id, input),
      service.act(admin, complaint.id, input),
    ]);
    expect(duplicate).toEqual(reviewed);
    expect(reviewed.status).toBe("IN_REVIEW");
    expect(await service.act(admin, complaint.id, input)).toEqual(reviewed);
    await expect(
      service.act(admin, complaint.id, {
        action: "REJECT",
        expectedVersion: 0,
        reason: "stale",
        commandKey: randomUUID(),
      }),
    ).rejects.toThrow();
    await expect(
      service.get(
        { userId: (await fixture()).user.id, role: "CUSTOMER" },
        complaint.id,
      ),
    ).rejects.toThrow();
    const final = await service.act(admin, complaint.id, {
      action: "RESOLVE",
      expectedVersion: 1,
      reason: "Refund approved",
      commandKey: randomUUID(),
    });
    expect(final.resolvedAt).not.toBeNull();
    expect(final.resolutionReason).toBe("Refund approved");
    expect(
      await prisma.complaintHistory.count({
        where: { complaintId: complaint.id },
      }),
    ).toBe(3);
  });
  it("keeps two concurrent different-order reviews in the aggregate without lost count or average", async () => {
    const a = await fixture();
    const b = await prisma.order.create({
      data: {
        publicCode: randomUUID(),
        customerId: a.customer.id,
        restaurantId: a.restaurant.id,
        status: "DELIVERED",
        paymentMethod: "CASH_ON_DELIVERY",
        currency: "UAH",
        deliveryAddressText: "Test",
        subtotalPrice: 1,
        totalPrice: 1,
      },
    });
    await prisma.order.update({
      where: { id: a.order.id },
      data: { status: "DELIVERED" },
    });
    const useCase = new CreateRestaurantReviewUseCase(
      new PrismaReviewRepository(prisma),
      new PrismaOrderReviewReader(prisma),
      new PrismaRestaurantRatingWriter(prisma),
      new DurableDomainEventPublisher(prisma),
      new PrismaUnitOfWork(prisma),
    );
    await Promise.all([
      useCase.execute({
        currentUserId: a.user.id,
        orderId: a.order.id,
        rating: 2,
        comment: "First",
      }),
      useCase.execute({
        currentUserId: a.user.id,
        orderId: b.id,
        rating: 4,
        comment: "Second",
      }),
    ]);
    const restaurant = await prisma.restaurant.findUniqueOrThrow({
      where: { id: a.restaurant.id },
    });
    expect(restaurant.ratingCount).toBe(2);
    expect(restaurant.ratingAvg).toBe(3);
  });

  it("removes former-courier conversation access and unread counts after reassignment", async () => {
    const f = await fixture();
    const old = await prisma.user.create({ data: { role: "COURIER" } });
    const current = await prisma.user.create({ data: { role: "COURIER" } });
    const profile = await prisma.courierProfile.create({
      data: { userId: current.id },
    });
    await prisma.order.update({
      where: { id: f.order.id },
      data: { status: "ASSIGNED_TO_COURIER", courierId: profile.id },
    });
    const conversation = await prisma.conversation.create({
      data: {
        orderId: f.order.id,
        type: "ORDER",
        participants: {
          create: [
            { userId: f.user.id, role: "CUSTOMER" },
            { userId: old.id, role: "COURIER" },
            { userId: current.id, role: "COURIER" },
          ],
        },
      },
    });
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderUserId: f.user.id,
        type: "USER",
        body: "Private current delivery",
      },
    });
    const repository = new PrismaConversationRepository(prisma);
    const view = await repository.findById(UUID.create(conversation.id));
    expect(view!.isParticipant(old.id)).toBe(false);
    expect(view!.isParticipant(current.id)).toBe(true);
    expect(
      await new PrismaMessageRepository(prisma).countUnreadByParticipantId(
        old.id,
      ),
    ).toBe(0);
    expect(await repository.findManyByUserId(old.id)).toHaveLength(0);
  });
  it("rolls back a review when aggregate writing fails and maps concurrent duplicate creation to 409", async () => {
    const f = await fixture();
    await prisma.order.update({
      where: { id: f.order.id },
      data: { status: "DELIVERED" },
    });
    const reviews = new PrismaReviewRepository(prisma);
    const reader = new PrismaOrderReviewReader(prisma);
    const events = new DurableDomainEventPublisher(prisma);
    const uow = new PrismaUnitOfWork(prisma);
    const command = {
      currentUserId: f.user.id,
      orderId: f.order.id,
      rating: 5,
      comment: "Test",
    };
    const broken = new CreateRestaurantReviewUseCase(
      reviews,
      reader,
      {
        updateRating: async () => {
          throw new Error("rating unavailable");
        },
      },
      events,
      uow,
    );
    await expect(broken.execute(command)).rejects.toThrow("rating unavailable");
    expect(await prisma.review.count({ where: { orderId: f.order.id } })).toBe(
      0,
    );
    const correct = new CreateRestaurantReviewUseCase(
      reviews,
      reader,
      new PrismaRestaurantRatingWriter(prisma),
      events,
      uow,
    );
    const outcomes = await Promise.allSettled([
      correct.execute(command),
      correct.execute(command),
    ]);
    expect(outcomes.filter((row) => row.status === "fulfilled")).toHaveLength(
      1,
    );
    const failure = outcomes.find(
      (row) => row.status === "rejected",
    ) as PromiseRejectedResult;
    expect(failure.reason.httpStatus).toBe(409);
    expect(
      (
        await prisma.restaurant.findUniqueOrThrow({
          where: { id: f.restaurant.id },
        })
      ).ratingCount,
    ).toBe(1);
  });

  it("deduplicates concurrent uncertain checkout retries and preserves recipient contacts", async () => {
    const f = await fixture();
    const address = await prisma.customerAddress.create({
      data: {
        customerId: f.customer.id,
        city: "Kyiv",
        street: "Test",
        building: "1",
      },
    });
    const item = await prisma.menuItem.create({
      data: {
        restaurantId: f.restaurant.id,
        name: "Quote dish",
        price: 9.99,
        status: "AVAILABLE",
      },
    });
    const useCase = new CreateOrderUseCase(
      new PrismaOrderRepository(prisma),
      new PrismaCustomerOrderReader(prisma),
      new PrismaCatalogOrderReader(prisma, new PrismaCatalogRevision(prisma)),
      new PrismaRestaurantOrderReader(prisma),
      new PrismaRestaurantAccessReader(prisma),
      { generate: () => randomUUID() },
      new DurableDomainEventPublisher(prisma),
      new PrismaUnitOfWork(prisma),
      new ConfigService(),
    );
    const command = CreateOrderCommand.create({
      catalogVersion: 0,
      currentUserId: f.user.id,
      restaurantId: f.restaurant.id,
      customerAddressId: address.id,
      paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      checkoutKey: randomUUID(),
      expectedTotal:
        (999 + 4900 + getRestaurantServiceFee(f.restaurant.id) * 100) / 100,
      recipientName: "Another recipient",
      recipientPhone: "+380501112233",
      items: [{ menuItemId: item.id, quantity: 1 }],
    });
    const [a, b] = await Promise.all([
      useCase.execute(command),
      useCase.execute(command),
    ]);
    expect(a.orderId).toBe(b.orderId);
    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: a.orderId },
    });
    expect(saved.recipientName).toBe("Another recipient");
    expect(saved.recipientPhone).toBe("+380501112233");
    expect(
      await prisma.order.count({
        where: { customerId: f.customer.id, checkoutKey: command.checkoutKey },
      }),
    ).toBe(1);
    await expect(
      useCase.execute({ ...command, expectedTotal: 1 }),
    ).rejects.toThrow();
  });
  it("keeps administrative settlements and cancellation compensation aligned with durable attempts", async () => {
    const paid = await paymentFixture();
    const mark = new MarkPaymentPaidUseCase(
      paid.repository,
      paid.orders,
      paid.events,
      paid.uow,
      paid.ledger,
      paid.reader,
    );
    const command = {
      paymentId: paid.payment.id.value,
      providerPaymentId: paid.attempt.providerPaymentId,
      paidAt: null,
    };
    await mark.execute(command);
    await mark.execute(command);
    expect(
      (
        await prisma.paymentAttempt.findUniqueOrThrow({
          where: { id: paid.attempt.id },
        })
      ).status,
    ).toBe("PAID");
    await paid.callbacks.execute({
      provider: PaymentProvider.MOCK,
      payload: paid.payload,
    });
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: paid.payment.id.value },
        })
      ).status,
    ).toBe("PAID");
    const cancelled = await paymentFixture();
    const cancel = new CancelPaymentUseCase(
      cancelled.repository,
      cancelled.orders,
      cancelled.events,
      cancelled.uow,
      cancelled.ledger,
    );
    await cancel.execute({ paymentId: cancelled.payment.id.value });
    await cancelled.callbacks.execute({
      provider: PaymentProvider.MOCK,
      payload: cancelled.payload,
    });
    expect(
      (
        await prisma.order.findUniqueOrThrow({
          where: { id: cancelled.order.id },
        })
      ).paymentStatus,
    ).toBe("CANCELLED");
    await cancelled.worker.tick(new Date(Date.now() + 120_000));
    expect(
      (
        await prisma.payment.findUniqueOrThrow({
          where: { id: cancelled.payment.id.value },
        })
      ).status,
    ).toBe("REFUNDED");
    expect(
      (
        await prisma.order.findUniqueOrThrow({
          where: { id: cancelled.order.id },
        })
      ).status,
    ).toBe("CREATED");
  });
  it.each(["PENDING", "PAID"] as const)(
    "compensates late attempt A while current attempt B stays %s, with retry and final replay",
    async (currentStatus) => {
      const f = await paymentFixture();
      const fail = { ...f.payload, eventId: randomUUID(), status: "FAILED" };
      fail.signature = mockCallbackSignature(fail, secret);
      await f.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: fail,
      });
      const create = new CreatePaymentUseCase(
        f.repository,
        f.reader,
        f.orders,
        f.events,
        new PaymentProviderSelector(),
        f.uow,
        f.ledger,
      );
      await create.execute({
        currentUserId: f.user.id,
        orderId: f.order.id,
        idempotencyKey: randomUUID(),
      });
      await f.worker.tick();
      const latest = await prisma.paymentAttempt.findFirstOrThrow({
        where: { paymentId: f.payment.id.value },
        orderBy: { createdAt: "desc" },
      });
      expect(latest.id).not.toBe(f.attempt.id);
      if (currentStatus === "PAID") {
        const paid = {
          ...f.payload,
          eventId: randomUUID(),
          attemptId: latest.id,
          providerPaymentId: latest.providerPaymentId,
          status: "PAID",
        };
        paid.signature = mockCallbackSignature(paid, secret);
        await f.callbacks.execute({
          provider: PaymentProvider.MOCK,
          payload: paid,
        });
      }
      const late = { ...f.payload, eventId: randomUUID(), status: "PAID" };
      late.signature = mockCallbackSignature(late, secret);
      await f.callbacks.execute({
        provider: PaymentProvider.MOCK,
        payload: late,
      });
      const unavailable = Object.create(f.mock) as MockCardPaymentProvider;
      unavailable.refund = async () => {
        throw new Error("refund temporarily unavailable");
      };
      const failedWorker = new PaymentWorkflowWorker(
        f.ledger,
        [unavailable],
        f.repository,
        f.orders,
        f.events,
        f.uow,
        f.callbacks,
      );
      await failedWorker.tick(new Date(Date.now() + 60_000));
      expect(
        (
          await prisma.paymentOperation.findUniqueOrThrow({
            where: {
              attemptId_kind: { attemptId: f.attempt.id, kind: "REFUND" },
            },
          })
        ).completedAt,
      ).toBeNull();
      const restarted = new PaymentWorkflowWorker(
        f.ledger,
        f.providers,
        f.repository,
        f.orders,
        f.events,
        f.uow,
        f.callbacks,
      );
      await restarted.tick(new Date(Date.now() + 120_000));
      expect(
        (
          await prisma.paymentAttempt.findUniqueOrThrow({
            where: { id: f.attempt.id },
          })
        ).status,
      ).toBe("REFUNDED");
      expect(
        (
          await prisma.mockProviderTransaction.findUniqueOrThrow({
            where: { attemptId: f.attempt.id },
          })
        ).status,
      ).toBe("REFUNDED");
      expect(
        (
          await prisma.payment.findUniqueOrThrow({
            where: { id: f.payment.id.value },
          })
        ).status,
      ).toBe(currentStatus);
      expect(
        (
          await prisma.paymentAttempt.findUniqueOrThrow({
            where: { id: latest.id },
          })
        ).status,
      ).toBe(currentStatus);
      for (const eventId of [late.eventId, randomUUID()]) {
        const repeat = { ...late, eventId };
        repeat.signature = mockCallbackSignature(repeat, secret);
        await f.callbacks.execute({
          provider: PaymentProvider.MOCK,
          payload: repeat,
        });
      }
      expect(
        (
          await prisma.paymentAttempt.findUniqueOrThrow({
            where: { id: f.attempt.id },
          })
        ).status,
      ).toBe("REFUNDED");
      expect(
        (
          await prisma.mockProviderTransaction.findUniqueOrThrow({
            where: { attemptId: f.attempt.id },
          })
        ).status,
      ).toBe("REFUNDED");
    },
  );
});
