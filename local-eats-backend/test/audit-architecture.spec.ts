import { Test } from "@nestjs/testing";
import { ValidationPipe, type INestApplication } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { PrismaService } from "../src/shared/infrastructure/database/prisma.service";
import { DurableDomainEventPublisher } from "../src/shared/infrastructure/events/durable-domain-event-publisher";
import { PrismaUnitOfWork } from "../src/shared/infrastructure/database/prisma-unit-of-work";
import { getRestaurantServiceFee } from "../src/shared/domain/pricing/restaurant-pricing";
import {
  CATALOG_REVISION,
  type CatalogRevision,
} from "../src/modules/catalog/application/ports/catalog-revision.port";
import {
  CATALOG_ORDER_READER,
  type CatalogOrderReader,
} from "../src/modules/orders/application/ports/catalog-order-reader.port";
import { ChangeMenuItemStatusUseCase } from "../src/modules/catalog/application/use-cases/change-menu-item-status/change-menu-item-status.use-case";
import { ChangeMenuItemStatusCommand } from "../src/modules/catalog/application/use-cases/change-menu-item-status/change-menu-item-status.command";
import { MenuItemStatus } from "../src/modules/catalog/domain/enums/menu-item-status.enum";

const url = process.env.AUDIT_DATABASE_URL;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  !new URL(url).pathname.endsWith("_test")
)
  throw new Error("Disposable local AUDIT_DATABASE_URL required");
if (!process.env.AUDIT_REDIS_PORT)
  throw new Error("Disposable AUDIT_REDIS_PORT required");
Object.assign(process.env, {
  DATABASE_URL: url,
  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: process.env.AUDIT_REDIS_PORT,
  REDIS_KEY_PREFIX: `architecture-${randomUUID()}`,
  JWT_ACCESS_SECRET: "architecture-access-secret-at-least-32-chars",
  JWT_REFRESH_SECRET: "architecture-refresh-secret-at-least-32-chars",
});
let app: INestApplication;
let db: PrismaService;
let events: DurableDomainEventPublisher;
async function actor(role: "ADMIN" | "CUSTOMER" | "RESTAURANT_MANAGER") {
  const email = `architecture-${randomUUID()}@example.com`;
  const password = "Password123!";
  await request(app.getHttpServer())
    .post("/auth/register")
    .send({ email, password })
    .expect(201);
  const user = await db.user.update({ where: { email }, data: { role } });
  const login = await request(app.getHttpServer())
    .post("/auth/login")
    .send({ identifier: email, password })
    .expect(200);
  return { user, auth: { Authorization: `Bearer ${login.body.accessToken}` } };
}
async function fixture() {
  const manager = await actor("RESTAURANT_MANAGER");
  const customer = await actor("CUSTOMER");
  const restaurant = await db.restaurant.create({
    data: {
      name: "Versioned menu",
      city: "Kyiv",
      addressText: "Restaurant",
      status: "ACTIVE",
    },
  });
  await db.restaurantStaff.create({
    data: {
      restaurantId: restaurant.id,
      userId: manager.user.id,
      role: "MANAGER",
    },
  });
  const profile = await db.customerProfile.create({
    data: { userId: customer.user.id },
  });
  const address = await db.customerAddress.create({
    data: {
      customerId: profile.id,
      city: "Kyiv",
      street: "Example",
      building: "1",
    },
  });
  const item = await db.menuItem.create({
    data: {
      restaurantId: restaurant.id,
      name: "Dish",
      price: 100,
      status: "AVAILABLE",
    },
  });
  return { manager, customer, restaurant, item, address };
}
beforeAll(async () => {
  const { AppModule } =
    require("../src/app.module") as typeof import("../src/app.module");
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  events = module.get(DurableDomainEventPublisher);
  jest.spyOn(events, "onApplicationBootstrap").mockImplementation(() => {});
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
afterEach(() => jest.restoreAllMocks());

function orderPayload(
  f: Awaited<ReturnType<typeof fixture>>,
  catalogVersion: number,
) {
  return {
    restaurantId: f.restaurant.id,
    customerAddressId: f.address.id,
    catalogVersion,
    expectedTotal: 149 + getRestaurantServiceFee(f.restaurant.id),
    checkoutKey: randomUUID(),
    recipientName: "Architecture recipient",
    recipientPhone: "+380501234567",
    paymentMethod: "CASH_ON_DELIVERY",
    items: [{ menuItemId: f.item.id, quantity: 1 }],
  };
}

it("returns an explicit catalog version and advances it on a committed menu change", async () => {
  const f = await fixture();
  const before = await request(app.getHttpServer())
    .get(`/public/restaurants/${f.restaurant.id}/catalog`)
    .expect(200);
  expect(Number.isSafeInteger(before.body.catalogVersion)).toBe(true);
  await request(app.getHttpServer())
    .patch(`/catalog/items/${f.item.id}/status`)
    .set(f.manager.auth)
    .send({ status: "UNAVAILABLE" })
    .expect(204);
  await events.drain(1000);
  const after = await request(app.getHttpServer())
    .get(`/public/restaurants/${f.restaurant.id}/catalog`)
    .expect(200);
  expect(after.body.catalogVersion).toBeGreaterThan(before.body.catalogVersion);
});

it("exposes a bounded read-only audit journal only to an administrator without raw secrets", async () => {
  const admin = await actor("ADMIN");
  const customer = await actor("CUSTOMER");
  const id = randomUUID();
  const eventType = `ArchitectureAuditProbe${randomUUID().replaceAll("-", "")}Event`;
  await db.outboxEvent.create({
    data: {
      id,
      type: eventType,
      handlerIds: [],
      payload: {
        orderId: randomUUID(),
        actorUserId: admin.user.id,
        occurredAt: new Date().toISOString(),
        password: "PRIVATE_PASSWORD",
        token: "PRIVATE_TOKEN",
        recipientPhone: "PRIVATE_PHONE",
      },
    },
  });
  await request(app.getHttpServer()).get("/admin/audit-events").expect(401);
  await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(customer.auth)
    .expect(403);
  const result = await request(app.getHttpServer())
    .get("/admin/audit-events")
    .query({ eventType, limit: 2 })
    .set(admin.auth)
    .expect(200);
  expect(result.body.items).toHaveLength(1);
  expect(result.body.items[0].id).toBe(id);
  expect(JSON.stringify(result.body)).not.toMatch(
    /PRIVATE_|password|recipientPhone|payload/,
  );
});

it("rejects a stale version even at the same total, stores the confirmed version and replays a completed key after later menu changes", async () => {
  const f = await fixture();
  const payload = orderPayload(f, 0);
  const before = await db.order.count({
    where: { restaurantId: f.restaurant.id },
  });
  await request(app.getHttpServer())
    .patch(`/catalog/items/${f.item.id}`)
    .set(f.manager.auth)
    .send({ description: "New composition" })
    .expect(204);
  const stale = await request(app.getHttpServer())
    .post("/orders")
    .set(f.customer.auth)
    .send(payload)
    .expect(409);
  expect(stale.body.error.code).toBe("CATALOG_CHANGED");
  const quote = stale.body.error.details.quote;
  expect(quote.catalogVersion).toBe(1);
  expect(quote.totalPrice).toBe(payload.expectedTotal);
  expect(quote.items[0]).toMatchObject({ menuItemId: f.item.id, price: 100 });
  expect(
    await db.order.count({ where: { restaurantId: f.restaurant.id } }),
  ).toBe(before);
  const confirmed = {
    ...payload,
    catalogVersion: quote.catalogVersion,
    checkoutKey: randomUUID(),
  };
  const created = await request(app.getHttpServer())
    .post("/orders")
    .set(f.customer.auth)
    .send(confirmed)
    .expect(201);
  expect(
    (await db.order.findUniqueOrThrow({ where: { id: created.body.id } }))
      .catalogVersion,
  ).toBe(1);
  await request(app.getHttpServer())
    .patch(`/catalog/items/${f.item.id}`)
    .set(f.manager.auth)
    .send({ description: "Another composition" })
    .expect(204);
  const repeated = await request(app.getHttpServer())
    .post("/orders")
    .set(f.customer.auth)
    .send(confirmed)
    .expect(201);
  expect(repeated.body.id).toBe(created.body.id);
  expect(
    await db.order.count({ where: { restaurantId: f.restaurant.id } }),
  ).toBe(1);
});

it("does not turn an inactive category into an orderable item when confirming a new menu version", async () => {
  const f = await fixture();
  const category = await db.menuCategory.create({ data: { restaurantId: f.restaurant.id, name: "Temporarily hidden" } });
  await db.menuItem.update({ where: { id: f.item.id }, data: { categoryId: category.id } });
  await request(app.getHttpServer()).patch(`/catalog/categories/${category.id}`).set(f.manager.auth).send({ isActive: false }).expect(204);
  const version = (await db.catalogRevision.findUniqueOrThrow({ where: { restaurantId: f.restaurant.id } })).version;
  await request(app.getHttpServer()).post("/orders").set(f.customer.auth).send(orderPayload(f, version)).expect(409);
  expect(await db.order.count({ where: { restaurantId: f.restaurant.id } })).toBe(0);
});

it("requires the public checkout version and rejects missing, fractional and negative versions", async () => {
  const f = await fixture();
  for (const version of [undefined, -1, 0.5, "0", 2147483648]) {
    await request(app.getHttpServer())
      .post("/orders")
      .set(f.customer.auth)
      .send({ ...orderPayload(f, 0), catalogVersion: version })
      .expect(400);
  }
  expect(
    await db.order.count({ where: { restaurantId: f.restaurant.id } }),
  ).toBe(0);
});

it("rolls back revision, menu and event together and rejects revision writes without UnitOfWork", async () => {
  const f = await fixture();
  const revision = app.get<CatalogRevision>(CATALOG_REVISION);
  await expect(revision.advance(f.restaurant.id)).rejects.toThrow("UnitOfWork");
  const initialEvents = await db.outboxEvent.count();
  await expect(
    new PrismaUnitOfWork(db).run(async () => {
      await app.get(ChangeMenuItemStatusUseCase).execute(
        ChangeMenuItemStatusCommand.create({
          currentUserId: f.manager.user.id,
          menuItemId: f.item.id,
          status: MenuItemStatus.UNAVAILABLE,
        }),
      );
      expect(await revision.lockVersion(f.restaurant.id)).toBe(1);
      throw new Error("force rollback");
    }),
  ).rejects.toThrow("force rollback");
  expect(
    (await db.menuItem.findUniqueOrThrow({ where: { id: f.item.id } })).status,
  ).toBe("AVAILABLE");
  expect(
    await db.catalogRevision.findUnique({
      where: { restaurantId: f.restaurant.id },
    }),
  ).toBeNull();
  expect(await db.outboxEvent.count()).toBe(initialEvents);
});

it("validates checkout against a separately committing menu mutation under the same database lock", async () => {
  const f = await fixture();
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const written = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const mutation = new PrismaUnitOfWork(db).run(async () => {
    await app.get(ChangeMenuItemStatusUseCase).execute(
      ChangeMenuItemStatusCommand.create({
        currentUserId: f.manager.user.id,
        menuItemId: f.item.id,
        status: MenuItemStatus.AVAILABLE,
      }),
    );
    entered();
    await held;
  });
  await written;
  const reader = app.get<CatalogOrderReader>(CATALOG_ORDER_READER);
  const original = reader.lockCatalogVersion.bind(reader);
  let checkoutEntered!: () => void;
  const checking = new Promise<void>((resolve) => {
    checkoutEntered = resolve;
  });
  jest.spyOn(reader, "lockCatalogVersion").mockImplementation(async (id) => {
    checkoutEntered();
    return original(id);
  });
  const pending = request(app.getHttpServer())
    .post("/orders")
    .set(f.customer.auth)
    .send(orderPayload(f, 0))
    .then((response) => response);
  try {
    await checking;
  } finally {
    release();
  }
  await mutation;
  const result = await pending;
  expect(result.status).toBe(409);
  expect(result.body.error.code).toBe("CATALOG_CHANGED");
  expect(result.body.error.details.quote.catalogVersion).toBe(1);
  expect(
    await db.order.count({ where: { restaurantId: f.restaurant.id } }),
  ).toBe(0);
});

it("paginates and filters the immutable audit projection without omissions, payload leaks or writes", async () => {
  const admin = await actor("ADMIN");
  const eventType = `AuditPagination${randomUUID().replaceAll("-", "")}Event`;
  const timestamp = new Date("2026-01-01T12:00:00.000Z");
  const ids: string[] = [];
  let systemId = "";
  for (let i = 0; i < 5; i++) {
    const id = randomUUID();
    ids.push(id);
    if (i === 0) systemId = id;
    await db.outboxEvent.create({
      data: {
        id,
        type: eventType,
        createdAt: timestamp,
        handlerIds: ["future.consumer"],
        lastError: "PRIVATE_ERROR",
        payload: {
          actorUserId: i === 0 ? "system" : admin.user.id,
          orderId: randomUUID(),
          password: "PRIVATE_PASSWORD",
          token: "PRIVATE_TOKEN",
        },
      },
    });
  }
  const found: string[] = [];
  let cursor: string | undefined;
  do {
    const result = await request(app.getHttpServer())
      .get("/admin/audit-events")
      .set(admin.auth)
      .query({
        eventType,
        limit: 2,
        ...(cursor ? { cursor } : {}),
        from: timestamp.toISOString(),
        to: timestamp.toISOString(),
      })
      .expect(200);
    expect(result.body.items.length).toBeLessThanOrEqual(2);
    expect(JSON.stringify(result.body)).not.toMatch(
      /PRIVATE_|payload|lastError/,
    );
    const system = result.body.items.find(
      (item: { id: string }) => item.id === systemId,
    );
    if (system)
      expect(system).toMatchObject({ actorType: "SYSTEM", actorUserId: null });
    found.push(...result.body.items.map((item: { id: string }) => item.id));
    cursor = result.body.nextCursor ?? undefined;
  } while (cursor);
  expect(found).toEqual(ids.sort().reverse());
  expect(await db.outboxEvent.count({ where: { type: eventType } })).toBe(5);
  await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(admin.auth)
    .query({ limit: 101 })
    .expect(400);
  await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(admin.auth)
    .query({ cursor: randomUUID() })
    .expect(400);
  await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(admin.auth)
    .query({ from: "invalid" })
    .expect(400);
  await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(admin.auth)
    .query({ from: "2026-02-01", to: "2026-01-01" })
    .expect(400);
  await request(app.getHttpServer())
    .post("/admin/audit-events")
    .set(admin.auth)
    .send({})
    .expect(404);
  await request(app.getHttpServer())
    .delete(`/admin/audit-events/${ids[0]}`)
    .set(admin.auth)
    .expect(404);
});

it("never exposes uncommitted or rolled-back business events in the administrator journal", async () => {
  const admin = await actor("ADMIN");
  const eventType = `AuditRollback${randomUUID().replaceAll("-", "")}Event`;
  await expect(
    new PrismaUnitOfWork(db).run(async () => {
      await db.outboxEvent.create({
        data: {
          id: randomUUID(),
          type: eventType,
          payload: {},
          handlerIds: [],
        },
      });
      const pending = await request(app.getHttpServer())
        .get("/admin/audit-events")
        .set(admin.auth)
        .query({ eventType })
        .expect(200);
      expect(pending.body.items).toEqual([]);
      throw new Error("force journal rollback");
    }),
  ).rejects.toThrow("force journal rollback");
  const after = await request(app.getHttpServer())
    .get("/admin/audit-events")
    .set(admin.auth)
    .query({ eventType })
    .expect(200);
  expect(after.body.items).toEqual([]);
});
