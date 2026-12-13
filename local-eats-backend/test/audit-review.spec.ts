import { Test } from "@nestjs/testing";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import request from "supertest";
import { PrismaService } from "../src/shared/infrastructure/database/prisma.service";
import { DurableDomainEventPublisher } from "../src/shared/infrastructure/events/durable-domain-event-publisher";
import { PrismaUnitOfWork } from "../src/shared/infrastructure/database/prisma-unit-of-work";
import {
  ORDER_DELIVERY_READER,
  type OrderDeliveryReader,
} from "../src/modules/orders/application/ports/order-delivery-reader.port";
import { CACHE_SERVICE } from "../src/shared/infrastructure/redis/redis.tokens";
import type { CatalogReadModel } from "../src/modules/catalog/application/ports/catalog-reader.port";
import type { CachePort } from "../src/shared/infrastructure/redis/cache.port";
import { ChangeMenuItemStatusUseCase } from "../src/modules/catalog/application/use-cases/change-menu-item-status/change-menu-item-status.use-case";
import { MenuItemStatus } from "../src/modules/catalog/domain/enums/menu-item-status.enum";
const url = process.env.AUDIT_DATABASE_URL;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  !new URL(url).pathname.endsWith("_test")
)
  throw new Error("Disposable local AUDIT_DATABASE_URL required");
process.env.DATABASE_URL = url;
if (!process.env.AUDIT_REDIS_PORT)
  throw new Error("Disposable AUDIT_REDIS_PORT required");
Object.assign(process.env, {
  JWT_ACCESS_SECRET: "review-access-secret-at-least-32-characters",
  JWT_REFRESH_SECRET: "review-refresh-secret-at-least-32-characters",
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: process.env.AUDIT_REDIS_PORT,
  REDIS_KEY_PREFIX: "review-" + randomUUID(),
  MOCK_PAYMENTS_ENABLED: "true",
  MOCK_PAYMENT_WEBHOOK_SECRET: "review-mock-secret-at-least-32-characters",
});
class TestCache implements CachePort {
  values = new Map<string, unknown>();
  failures = 0;
  failureKey?: string;
  deletes: string[] = [];
  onDelete?: () => Promise<void>;
  async get<T>(key: string): Promise<T | null> {
    return structuredClone(this.values.get(key) ?? null) as T | null;
  }
  async set<T>(key: string, value: T) {
    this.values.set(key, structuredClone(value));
  }
  async delete(key: string) {
    if (this.failures > 0 && (!this.failureKey || this.failureKey === key)) {
      this.failures--;
      throw new Error("cache unavailable");
    }
    this.values.delete(key);
    this.deletes.push(key);
    await this.onDelete?.();
  }
  async deleteByPattern() {
    this.values.clear();
  }
  async remember<T>(key: string, _ttl: number, factory: () => Promise<T>) {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const result = await factory();
    await this.set(key, result);
    return result;
  }
}
const cache = new TestCache();
function barrier() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}
let app: INestApplication,
  db: PrismaService,
  publisher: DurableDomainEventPublisher;
async function actor(
  role: "ADMIN" | "COURIER" | "CUSTOMER" | "RESTAURANT_MANAGER",
) {
  const email = `review-${randomUUID()}@example.com`,
    password = "Password123!";
  await request(app.getHttpServer())
    .post("/auth/register")
    .send({ email, password })
    .expect(201);
  const user = await db.user.update({ where: { email }, data: { role } });
  const login = await request(app.getHttpServer())
    .post("/auth/login")
    .send({ identifier: email, password })
    .expect(200);
  const courier =
    role === "COURIER"
      ? await db.courierProfile.create({
          data: {
            userId: user.id,
            displayName: "Review courier",
            verificationStatus: "VERIFIED",
            profileStatus: "ACTIVE",
            availabilityStatus: "ONLINE",
          },
        })
      : null;
  return {
    user,
    courier,
    auth: { Authorization: `Bearer ${login.body.accessToken}` },
  };
}
async function fixture() {
  const admin = await actor("ADMIN"),
    customer = await actor("CUSTOMER"),
    manager = await actor("RESTAURANT_MANAGER"),
    a = await actor("COURIER"),
    b = await actor("COURIER");
  const profile = await db.customerProfile.create({
    data: { userId: customer.user.id },
  });
  const restaurant = await db.restaurant.create({
    data: {
      name: "Review route",
      city: "Kyiv",
      addressText: "Restaurant address",
      status: "ACTIVE",
    },
  });
  await db.restaurantStaff.create({
    data: {
      userId: manager.user.id,
      restaurantId: restaurant.id,
      role: "MANAGER",
    },
  });
  const order = await db.order.create({
    data: {
      publicCode: randomUUID(),
      customerId: profile.id,
      restaurantId: restaurant.id,
      status: "READY_FOR_PICKUP",
      paymentMethod: "CASH_ON_DELIVERY",
      currency: "UAH",
      deliveryAddressText: "PRIVATE ADDRESS Apt42",
      recipientName: "PRIVATE RECIPIENT",
      recipientPhone: "+380501119988",
      subtotalPrice: 100,
      totalPrice: 149,
      deliveryFee: 49,
    },
  });
  await db.$executeRaw`UPDATE orders SET delivery_location=ST_SetSRID(ST_MakePoint(30.521234,50.451234),4326)::geography WHERE id=${order.id}`;
  return { admin, customer, manager, a, b, order, restaurant };
}
async function assign(f: Awaited<ReturnType<typeof fixture>>) {
  await request(app.getHttpServer())
    .patch(`/deliveries/orders/${f.order.id}/assign-courier`)
    .set(f.admin.auth)
    .send({ courierProfileId: f.a.courier!.id })
    .expect(200);
}
const problem = { type: "OTHER", description: "Road blocked" };
async function report(f: Awaited<ReturnType<typeof fixture>>) {
  return request(app.getHttpServer())
    .post(`/deliveries/orders/${f.order.id}/problems`)
    .set(f.a.auth)
    .send(problem)
    .expect(201);
}
const resolve = (id: string, auth: Record<string, string>) =>
  request(app.getHttpServer())
    .patch(`/admin/deliveries/problems/${id}/resolve`)
    .set(auth)
    .send({});
beforeAll(async () => {
  const { AppModule } =
    require("../src/app.module") as typeof import("../src/app.module");
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CACHE_SERVICE)
    .useValue(cache)
    .compile();
  publisher = module.get(DurableDomainEventPublisher);
  jest.spyOn(publisher, "onApplicationBootstrap").mockImplementation(() => {}); // Deterministic manual drain; actual module subscriptions still run.
  app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
  await app.listen(0, "127.0.0.1");
  db = app.get(PrismaService);
}, 30000);
afterAll(async () => {
  await app?.close();
}, 30000);
afterEach(() => {
  jest.restoreAllMocks();
  cache.onDelete = undefined;
  cache.failures = 0;
  cache.failureKey = undefined;
});
it("redacts serialized recipient contacts/address/location from unclaimed/history and both terminal detail aliases, preserving active current and owner/staff/admin", async () => {
  const f = await fixture();
  const safe = (body: unknown) => {
    const text = JSON.stringify(body);
    for (const secret of [
      "PRIVATE ADDRESS",
      "PRIVATE RECIPIENT",
      "+380501119988",
      "30.521234",
      "50.451234",
    ])
      expect(text).not.toContain(secret);
    expect(text).not.toMatch(/"recipient(Name|Phone)"/);
  };
  const queue = await request(app.getHttpServer())
    .get("/courier/deliveries/available")
    .set(f.b.auth)
    .expect(200);
  const queued = queue.body.find(
    (row: { orderId: string }) => row.orderId === f.order.id,
  );
  expect(queued.restaurantName).toBe("Review route");
  safe(queued);
  await assign(f);
  for (const path of [
    `/courier/deliveries/${f.order.id}`,
    `/deliveries/orders/${f.order.id}`,
  ]) {
    expect(
      JSON.stringify(
        (await request(app.getHttpServer()).get(path).set(f.a.auth).expect(200))
          .body,
      ),
    ).toContain("+380501119988");
    await request(app.getHttpServer()).get(path).set(f.b.auth).expect(403);
  }
  await request(app.getHttpServer())
    .patch(`/courier/deliveries/${f.order.id}/pick-up`)
    .set(f.a.auth)
    .send({})
    .expect(200);
  await request(app.getHttpServer())
    .patch(`/courier/deliveries/${f.order.id}/start`)
    .set(f.a.auth)
    .send({})
    .expect(200);
  safe(
    (
      await request(app.getHttpServer())
        .patch(`/courier/deliveries/${f.order.id}/delivered`)
        .set(f.a.auth)
        .send({})
        .expect(200)
    ).body,
  );
  const history = await request(app.getHttpServer())
    .get("/courier/deliveries/history")
    .set(f.a.auth)
    .expect(200);
  safe(
    history.body.find((row: { orderId: string }) => row.orderId === f.order.id),
  );
  for (const path of [
    `/courier/deliveries/${f.order.id}`,
    `/deliveries/orders/${f.order.id}`,
  ]) {
    safe(
      (await request(app.getHttpServer()).get(path).set(f.a.auth).expect(200))
        .body,
    );
    if (path.startsWith("/deliveries/"))
      for (const privileged of [f.admin, f.customer, f.manager])
        expect(
          JSON.stringify(
            (
              await request(app.getHttpServer())
                .get(path)
                .set(privileged.auth)
                .expect(200)
            ).body,
          ),
        ).toContain("+380501119988");
  }
}, 30000);
it("rejects the previous courier report after a real committed reassignment interleaves with its first snapshot", async () => {
  const f = await fixture();
  await assign(f);
  const reader = app.get<OrderDeliveryReader>(ORDER_DELIVERY_READER),
    original = reader.findById.bind(reader),
    read = barrier(),
    go = barrier();
  let once = true;
  jest.spyOn(reader, "findById").mockImplementation(async (id) => {
    const row = await original(id);
    if (once && id === f.order.id) {
      once = false;
      read.release();
      await go.wait;
    }
    return row;
  });
  const pending = request(app.getHttpServer())
    .post(`/deliveries/orders/${f.order.id}/problems`)
    .set(f.a.auth)
    .send(problem)
    .then((response) => response);
  await read.wait;
  const prior = await db.order.findUniqueOrThrow({ where: { id: f.order.id } });
  await request(app.getHttpServer())
    .patch(`/admin/deliveries/orders/${f.order.id}/reassign`)
    .set(f.admin.auth)
    .send({
      courierProfileId: f.b.courier!.id,
      expectedVersion: prior.version,
      reason: "Transfer before report",
    })
    .expect(200);
  const history = await db.orderStatusHistory.count({
    where: { orderId: f.order.id },
  });
  go.release();
  const response = await pending;
  expect([403, 409]).toContain(response.status);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("ASSIGNED_TO_COURIER");
  expect(
    await db.deliveryProblemReport.count({ where: { orderId: f.order.id } }),
  ).toBe(0);
  expect(
    await db.orderStatusHistory.count({ where: { orderId: f.order.id } }),
  ).toBe(history);
  expect(
    await db.outboxEvent.count({
      where: {
        type: "DeliveryProblemReportedEvent",
        payload: { path: ["orderId"], equals: f.order.id },
      },
    }),
  ).toBe(0);
  await request(app.getHttpServer())
    .post(`/deliveries/orders/${f.order.id}/problems`)
    .set(f.b.auth)
    .send(problem)
    .expect(201);
}, 30000);
it("keeps PROBLEM until the last of two OPEN reports closes and records exactly one restoration", async () => {
  const f = await fixture();
  await assign(f);
  const first = await report(f),
    second = await report(f);
  await resolve(first.body.id, f.a.auth).expect(403);
  await resolve(first.body.id, f.admin.auth).expect(200);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("PROBLEM");
  await resolve(second.body.id, f.admin.auth).expect(200);
  await resolve(second.body.id, f.admin.auth).expect(409);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("ASSIGNED_TO_COURIER");
  expect(
    await db.deliveryProblemReport.count({
      where: { orderId: f.order.id, status: "OPEN" },
    }),
  ).toBe(0);
  expect(
    await db.orderStatusHistory.count({
      where: { orderId: f.order.id, status: "ASSIGNED_TO_COURIER" },
    }),
  ).toBe(2);
}, 30000);
it("serializes concurrent report resolutions and closes legacy OPEN rows without an invented status transition", async () => {
  const f = await fixture();
  await assign(f);
  await db.order.update({
    where: { id: f.order.id },
    data: {
      pickedUpAt: new Date(),
      status: "DELIVERING",
      version: { increment: 1 },
    },
  });
  const first = await report(f),
    second = await report(f);
  const results = await Promise.all([
    resolve(first.body.id, f.admin.auth),
    resolve(second.body.id, f.admin.auth),
  ]);
  expect(results.map((row) => row.status)).toEqual([200, 200]);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("DELIVERING");
  const legacy = await db.deliveryProblemReport.create({
    data: {
      orderId: f.order.id,
      reportedByUserId: f.a.user.id,
      type: "OTHER",
      description: "Legacy independent open report",
    },
  });
  const version = (
    await db.order.findUniqueOrThrow({ where: { id: f.order.id } })
  ).version;
  await resolve(legacy.id, f.admin.auth).expect(200);
  expect(
    (
      await db.deliveryProblemReport.findUniqueOrThrow({
        where: { id: legacy.id },
      })
    ).status,
  ).toBe("RESOLVED");
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).version,
  ).toBe(version);
}, 30000);
it("invalidates the actual public menu cache only after committed status change despite precommit refill", async () => {
  const f = await fixture();
  const item = await db.menuItem.create({
    data: {
      restaurantId: f.restaurant.id,
      name: "Window item",
      price: 123,
      status: "AVAILABLE",
    },
  });
  const get = () =>
    request(app.getHttpServer())
      .get(`/public/restaurants/${f.restaurant.id}/catalog`)
      .expect(200);
  expect((await get()).body.uncategorizedItems[0].status).toBe("AVAILABLE");
  cache.onDelete = async () => {
    await get();
  };
  const written = barrier(),
    go = barrier(),
    uow = new PrismaUnitOfWork(db);
  const changing = uow.run(async () => {
    await app.get(ChangeMenuItemStatusUseCase).execute({
      menuItemId: item.id,
      currentUserId: f.manager.user.id,
      status: MenuItemStatus.UNAVAILABLE,
    });
    written.release();
    await go.wait;
  });
  await written.wait;
  expect((await get()).body.uncategorizedItems[0].status).toBe("AVAILABLE");
  go.release();
  await changing;
  await publisher.drain(1000);
  expect((await get()).body.uncategorizedItems[0].status).toBe("UNAVAILABLE");
  const row = await db.outboxEvent.findFirstOrThrow({
    where: {
      type: "MenuItemStatusChangedEvent",
      payload: { path: ["menuItemId"], equals: item.id },
    },
  });
  expect(row.handlerIds).toContain("catalog.invalidatePublicCatalog");
  expect(row.deliveredAt).not.toBeNull();
}, 30000);

it.each(["reject", "pick-up"])(
  "rejects a stale report snapshot across current courier %s and leaves no partial work",
  async (action) => {
    const f = await fixture();
    await assign(f);
    const reader = app.get<OrderDeliveryReader>(ORDER_DELIVERY_READER),
      original = reader.findById.bind(reader),
      read = barrier(),
      go = barrier();
    let once = true;
    jest.spyOn(reader, "findById").mockImplementation(async (id) => {
      const value = await original(id);
      if (once && id === f.order.id) {
        once = false;
        read.release();
        await go.wait;
      }
      return value;
    });
    const pending = request(app.getHttpServer())
      .post(`/deliveries/orders/${f.order.id}/problems`)
      .set(f.a.auth)
      .send(problem)
      .then((response) => response);
    await read.wait;
    try {
      await request(app.getHttpServer())
        .patch(`/courier/deliveries/${f.order.id}/${action}`)
        .set(f.a.auth)
        .send(action === "reject" ? { reason: "Cannot collect" } : {})
        .expect(200);
    } finally {
      go.release();
    }
    const result = await pending;
    expect([403, 409]).toContain(result.status);
    expect(
      await db.deliveryProblemReport.count({ where: { orderId: f.order.id } }),
    ).toBe(0);
    expect(
      await db.orderStatusHistory.count({
        where: { orderId: f.order.id, status: "PROBLEM" },
      }),
    ).toBe(0);
  },
);
it("serializes a new OPEN report with final resolution in independent HTTP transactions", async () => {
  const f = await fixture();
  await assign(f);
  const first = await report(f);
  const { DELIVERY_PROBLEM_REPORT_REPOSITORY } =
    require("../src/modules/deliveries/application/ports/delivery-problem-report.repository.port") as typeof import("../src/modules/deliveries/application/ports/delivery-problem-report.repository.port");
  const repo = app.get<
    import("../src/modules/deliveries/application/ports/delivery-problem-report.repository.port").DeliveryProblemReportRepository
  >(DELIVERY_PROBLEM_REPORT_REPOSITORY);
  const save = repo.save.bind(repo),
    lock = repo.lockOrder.bind(repo),
    inserted = barrier(),
    resolving = barrier(),
    go = barrier();
  jest.spyOn(repo, "save").mockImplementation(async (value) => {
    await save(value);
    if (value.description === "Concurrent second") {
      inserted.release();
      await go.wait;
    }
  });
  jest.spyOn(repo, "lockOrder").mockImplementation(async (orderId) => {
    resolving.release();
    await lock(orderId);
  });
  const adding = request(app.getHttpServer())
    .post(`/deliveries/orders/${f.order.id}/problems`)
    .set(f.a.auth)
    .send({ ...problem, description: "Concurrent second" })
    .then((response) => response);
  await inserted.wait;
  const closing = resolve(first.body.id, f.admin.auth).then(
    (response) => response,
  );
  await resolving.wait;
  expect(
    await db.deliveryProblemReport.count({
      where: { orderId: f.order.id, status: "OPEN" },
    }),
  ).toBe(1);
  go.release();
  const [added, closed] = await Promise.all([adding, closing]);
  expect([added.status, closed.status]).toEqual([201, 200]);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("PROBLEM");
  expect(
    await db.deliveryProblemReport.count({
      where: { orderId: f.order.id, status: "OPEN" },
    }),
  ).toBe(1);
  await resolve(added.body.id, f.admin.auth).expect(200);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("ASSIGNED_TO_COURIER");
}, 30000);
it("rolls report/resolution history, order, report and outbox effects back together on publish failure", async () => {
  const f = await fixture();
  await assign(f);
  const before = await db.orderStatusHistory.count({
      where: { orderId: f.order.id },
    }),
    publish = publisher.publishAll.bind(publisher);
  const spy = jest
    .spyOn(publisher, "publishAll")
    .mockImplementation(async (events) => {
      if (
        events.some(
          (event) => event.constructor.name === "DeliveryProblemReportedEvent",
        )
      )
        throw new Error("report event unavailable");
      await publish(events);
    });
  await request(app.getHttpServer())
    .post(`/deliveries/orders/${f.order.id}/problems`)
    .set(f.a.auth)
    .send(problem)
    .expect(500);
  expect(
    await db.deliveryProblemReport.count({ where: { orderId: f.order.id } }),
  ).toBe(0);
  expect(
    await db.orderStatusHistory.count({ where: { orderId: f.order.id } }),
  ).toBe(before);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("ASSIGNED_TO_COURIER");
  spy.mockRestore();
  const open = await report(f);
  const problemHistory = await db.orderStatusHistory.count({
    where: { orderId: f.order.id },
  });
  const resolving = jest
    .spyOn(publisher, "publishAll")
    .mockImplementation(async (events) => {
      if (
        events.some(
          (event) => event.constructor.name === "DeliveryProblemResolvedEvent",
        )
      )
        throw new Error("resolution event unavailable");
      await publish(events);
    });
  await resolve(open.body.id, f.admin.auth).expect(500);
  expect(
    (
      await db.deliveryProblemReport.findUniqueOrThrow({
        where: { id: open.body.id },
      })
    ).status,
  ).toBe("OPEN");
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: f.order.id } })).status,
  ).toBe("PROBLEM");
  expect(
    await db.orderStatusHistory.count({ where: { orderId: f.order.id } }),
  ).toBe(problemHistory);
  expect(
    await db.outboxEvent.count({
      where: {
        type: "DeliveryProblemResolvedEvent",
        payload: { path: ["orderId"], equals: f.order.id },
      },
    }),
  ).toBe(0);
  resolving.mockRestore();
  await resolve(open.body.id, f.admin.auth).expect(200);
}, 30000);
it.each(["ASSIGNED_TO_COURIER", "DELIVERED"] as const)(
  "closes historical independent OPEN report on %s without changing order state/version",
  async (status) => {
    const f = await fixture();
    await assign(f);
    await db.order.update({
      where: { id: f.order.id },
      data: { status, version: { increment: 1 } },
    });
    const before = await db.order.findUniqueOrThrow({
      where: { id: f.order.id },
    });
    const legacy = await db.deliveryProblemReport.create({
      data: {
        orderId: f.order.id,
        reportedByUserId: f.a.user.id,
        type: "OTHER",
        description: "Report persisted under original independent semantics",
      },
    });
    await resolve(legacy.id, f.admin.auth).expect(200);
    await resolve(legacy.id, f.admin.auth).expect(409);
    const after = await db.order.findUniqueOrThrow({
      where: { id: f.order.id },
    });
    expect([after.status, after.version]).toEqual([
      before.status,
      before.version,
    ]);
  },
);
it("registers durable invalidation for every actual category/item mutation endpoint", async () => {
  const f = await fixture(),
    key = `catalog:public:${f.restaurant.id}`;
  const get = () =>
    request(app.getHttpServer())
      .get(`/public/restaurants/${f.restaurant.id}/catalog`)
      .expect(200);
  async function check(
    event: string,
    send: () => PromiseLike<unknown>,
    assert: (catalog: CatalogReadModel) => void,
  ) {
    const versionBefore = (await get()).body.catalogVersion;
    const deletes = cache.deletes.filter((value) => value === key).length;
    await send();
    expect(cache.deletes.filter((value) => value === key)).toHaveLength(
      deletes,
    );
    const row = await db.outboxEvent.findFirstOrThrow({
      where: {
        type: event,
        payload: { path: ["restaurantId"], equals: f.restaurant.id },
      },
      orderBy: { createdAt: "desc" },
    });
    expect(row.handlerIds).toContain("catalog.invalidatePublicCatalog");
    await publisher.drain(1000);
    const current = (await get()).body;
    expect(current.catalogVersion).toBe(versionBefore + 1);
    assert(current);
    expect(
      (await db.outboxEvent.findUniqueOrThrow({ where: { id: row.id } }))
        .deliveredAt,
    ).not.toBeNull();
  }
  await check(
    "MenuCategoryCreatedEvent",
    () =>
      request(app.getHttpServer())
        .post(`/restaurants/${f.restaurant.id}/catalog/categories`)
        .set(f.manager.auth)
        .send({ name: "FreshCategory", position: 0 })
        .expect(201),
    (catalog) => expect(catalog.categories[0].name).toBe("FreshCategory"),
  );
  const category = await db.menuCategory.findFirstOrThrow({
    where: { restaurantId: f.restaurant.id },
  });
  await check(
    "MenuCategoryUpdatedEvent",
    () =>
      request(app.getHttpServer())
        .patch(`/catalog/categories/${category.id}`)
        .set(f.manager.auth)
        .send({ name: "ChangedCategory" })
        .expect(204),
    (catalog) => expect(catalog.categories[0].name).toBe("ChangedCategory"),
  );
  await check(
    "MenuCategoryDeletedEvent",
    () =>
      request(app.getHttpServer())
        .delete(`/catalog/categories/${category.id}`)
        .set(f.manager.auth)
        .expect(204),
    (catalog) => expect(catalog.categories).toHaveLength(0),
  );
  await check(
    "MenuItemCreatedEvent",
    () =>
      request(app.getHttpServer())
        .post(`/restaurants/${f.restaurant.id}/catalog/items`)
        .set(f.manager.auth)
        .send({ name: "FreshItem", price: 123 })
        .expect(201),
    (catalog) => expect(catalog.uncategorizedItems[0].name).toBe("FreshItem"),
  );
  const item = await db.menuItem.findFirstOrThrow({
    where: { restaurantId: f.restaurant.id },
  });
  await check(
    "MenuItemUpdatedEvent",
    () =>
      request(app.getHttpServer())
        .patch(`/catalog/items/${item.id}`)
        .set(f.manager.auth)
        .send({ price: 222 })
        .expect(204),
    (catalog) => expect(catalog.uncategorizedItems[0].price).toBe(222),
  );
  await check(
    "MenuItemStatusChangedEvent",
    () =>
      request(app.getHttpServer())
        .patch(`/catalog/items/${item.id}/status`)
        .set(f.manager.auth)
        .send({ status: "UNAVAILABLE" })
        .expect(204),
    (catalog) =>
      expect(catalog.uncategorizedItems[0].status).toBe("UNAVAILABLE"),
  );
  await check(
    "MenuItemDeletedEvent",
    () =>
      request(app.getHttpServer())
        .delete(`/catalog/items/${item.id}`)
        .set(f.manager.auth)
        .expect(204),
    (catalog) => expect(catalog.uncategorizedItems).toHaveLength(0),
  );
}, 30000);
it("does not invalidate or publish rolled-back catalog mutations", async () => {
  const f = await fixture(),
    key = `catalog:public:${f.restaurant.id}`,
    item = await db.menuItem.create({
      data: {
        restaurantId: f.restaurant.id,
        name: "Rollback item",
        price: 100,
      },
    });
  const get = () =>
    request(app.getHttpServer())
      .get(`/public/restaurants/${f.restaurant.id}/catalog`)
      .expect(200);
  await get();
  const deletes = cache.deletes.length;
  await expect(
    new PrismaUnitOfWork(db).run(async () => {
      await app.get(ChangeMenuItemStatusUseCase).execute({
        menuItemId: item.id,
        currentUserId: f.manager.user.id,
        status: MenuItemStatus.UNAVAILABLE,
      });
      throw new Error("rollback");
    }),
  ).rejects.toThrow("rollback");
  expect(
    (await db.menuItem.findUniqueOrThrow({ where: { id: item.id } })).status,
  ).toBe("AVAILABLE");
  expect(
    await db.outboxEvent.count({
      where: {
        type: "MenuItemStatusChangedEvent",
        payload: { path: ["menuItemId"], equals: item.id },
      },
    }),
  ).toBe(0);
  expect(cache.deletes).toHaveLength(deletes);
  expect((await get()).body.uncategorizedItems[0].status).toBe("AVAILABLE");
  expect(cache.values.has(key)).toBe(true);
});
it("retries failed cache invalidation after a new production Nest graph starts and serves converged cache hits", async () => {
  const f = await fixture(),
    key = `catalog:public:${f.restaurant.id}`,
    item = await db.menuItem.create({
      data: { restaurantId: f.restaurant.id, name: "Retry item", price: 100 },
    });
  const get = () =>
    request(app.getHttpServer())
      .get(`/public/restaurants/${f.restaurant.id}/catalog`)
      .expect(200);
  await get();
  await request(app.getHttpServer())
    .patch(`/catalog/items/${item.id}/status`)
    .set(f.manager.auth)
    .send({ status: "UNAVAILABLE" })
    .expect(204);
  cache.failures = 1;
  cache.failureKey = key;
  await publisher.drain(1000);
  const row = await db.outboxEvent.findFirstOrThrow({
    where: {
      type: "MenuItemStatusChangedEvent",
      payload: { path: ["menuItemId"], equals: item.id },
    },
  });
  expect(row.deliveredAt).toBeNull();
  expect(row.lastError).toContain("cache unavailable");
  expect(
    await db.outboxReceipt.count({
      where: { eventId: row.id, handlerId: "catalog.invalidatePublicCatalog" },
    }),
  ).toBe(0);
  expect((await get()).body.uncategorizedItems[0].status).toBe("AVAILABLE");
  const { AppModule } =
    require("../src/app.module") as typeof import("../src/app.module");
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CACHE_SERVICE)
    .useValue(cache)
    .compile();
  const restarted = module.get(DurableDomainEventPublisher);
  jest.spyOn(restarted, "onApplicationBootstrap").mockImplementation(() => {});
  const second = module.createNestApplication();
  try {
    await second.init();
    await restarted.drain(1000, new Date(Date.now() + 120000));
    expect(
      (await db.outboxEvent.findUniqueOrThrow({ where: { id: row.id } }))
        .deliveredAt,
    ).not.toBeNull();
    expect(
      await db.outboxReceipt.count({
        where: {
          eventId: row.id,
          handlerId: "catalog.invalidatePublicCatalog",
        },
      }),
    ).toBe(1);
    expect((await get()).body.uncategorizedItems[0].status).toBe("UNAVAILABLE");
    expect((await get()).body.uncategorizedItems[0].status).toBe("UNAVAILABLE");
  } finally {
    await second.close();
  }
}, 30000);
