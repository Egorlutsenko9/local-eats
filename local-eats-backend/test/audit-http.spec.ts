import { Test } from "@nestjs/testing";
import { ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { randomUUID } from "crypto";
import type { INestApplication } from "@nestjs/common";
const url = process.env.AUDIT_DATABASE_URL;
if (
  !url ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  !new URL(url).pathname.endsWith("_test")
)
  throw new Error("Disposable local AUDIT_DATABASE_URL required");
process.env.DATABASE_URL = url;
process.env.JWT_ACCESS_SECRET = "audit-only-access-secret-with-32-characters";
process.env.JWT_REFRESH_SECRET = "audit-only-refresh-secret-with-32-characters";
if (!process.env.AUDIT_REDIS_PORT)
  throw new Error("Set AUDIT_REDIS_PORT to the disposable isolated Redis port");
process.env.REDIS_HOST = "127.0.0.1";
process.env.REDIS_PORT = process.env.AUDIT_REDIS_PORT;
process.env.REDIS_KEY_PREFIX = `audit-${randomUUID()}`;
process.env.MOCK_PAYMENTS_ENABLED = "true";
process.env.MOCK_PAYMENT_WEBHOOK_SECRET =
  "audit-only-mock-secret-with-32-characters";

describe("Full production Nest graph and HTTP authentication regressions", () => {
  let app: INestApplication;
  beforeAll(async () => {
    const { AppModule } =
      require("../src/app.module") as typeof import("../src/app.module");
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  }, 30000);
  afterAll(async () => {
    await app?.close();
  }, 30000);
  it("boots all worker and module providers and serves the actual public catalog", async () => {
    const response = await request(app.getHttpServer())
      .get("/public/restaurants")
      .expect(200);
    expect(Array.isArray(response.body)).toBe(true);
    for (const restaurant of response.body) {
      expect(restaurant).toHaveProperty("cuisine");
      expect(restaurant).toHaveProperty("minOrderAmount");
    }
  });
  it("removes OAuth routes, rejects unsigned webhooks and maps expired JWT to 401", async () => {
    await request(app.getHttpServer())
      .post("/auth/login/google")
      .send({ email: "admin@example.com" })
      .expect(404);
    await request(app.getHttpServer())
      .post("/auth/login/apple")
      .send({ email: "admin@example.com" })
      .expect(404);
    await request(app.getHttpServer())
      .post("/payments/webhooks/MOCK")
      .send({ paymentId: randomUUID(), status: "PAID" })
      .expect(400);
    await request(app.getHttpServer())
      .get("/account/me")
      .set("Authorization", "Bearer invalid")
      .expect(401);
    await request(app.getHttpServer())
      .post("/auth/password-reset/confirm")
      .send({ userId: randomUUID(), newPassword: "Password123!" })
      .expect(400);
  });
  it("creates a real password session and revokes access immediately on logout", async () => {
    const email = `audit-${randomUUID()}@example.com`;
    const password = "Password123!";
    await request(app.getHttpServer())
      .post("/auth/register")
      .send({ email, password })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ identifier: email, password })
      .expect(200);
    const token = login.body.accessToken;
    const refresh = login.body.refreshToken;
    expect(typeof token).toBe("string");
    await request(app.getHttpServer())
      .get("/account/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    await request(app.getHttpServer())
      .post("/auth/logout")
      .send({ refreshToken: refresh })
      .expect(201);
    await request(app.getHttpServer())
      .get("/account/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(401);
  });
  it("rejects whitespace/empty profile edits through HTTP without changing the saved name", async () => {
    const email = `profile-${randomUUID()}@example.com`,
      password = "Password123!";
    await request(app.getHttpServer())
      .post("/auth/register")
      .send({ email, password })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ identifier: email, password })
      .expect(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };
    await request(app.getHttpServer())
      .post("/customers/me")
      .set(auth)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .patch("/customers/me")
      .set(auth)
      .send({ displayName: "SavedName" })
      .expect(204);
    for (const displayName of ["", "   "]) {
      await request(app.getHttpServer())
        .patch("/customers/me")
        .set(auth)
        .send({ displayName })
        .expect(400);
      const profile = await request(app.getHttpServer())
        .get("/customers/me")
        .set(auth)
        .expect(200);
      expect(profile.body.displayName).toBe("SavedName");
    }
    await request(app.getHttpServer())
      .patch("/customers/me")
      .set(auth)
      .send({ displayName: null })
      .expect(204);
    expect(
      (
        await request(app.getHttpServer())
          .get("/customers/me")
          .set(auth)
          .expect(200)
      ).body.displayName,
    ).toBeNull();
  });
  it("administratively reassigns before pickup with atomic capacity, current chat access and version races", async () => {
    const { PrismaService } =
      require("../src/shared/infrastructure/database/prisma.service") as typeof import("../src/shared/infrastructure/database/prisma.service");
    const db = app.get(PrismaService);
    async function actor(
      role: "ADMIN" | "COURIER" | "CUSTOMER" | "RESTAURANT_MANAGER",
    ) {
      const email = `reassign-${randomUUID()}@example.com`,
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
                displayName: "Test Courier",
                verificationStatus: "VERIFIED",
                profileStatus: "ACTIVE",
                availabilityStatus: "ONLINE",
                vehicleType: "BICYCLE",
              },
            })
          : null;
      return {
        user,
        courier,
        auth: { Authorization: `Bearer ${login.body.accessToken}` },
      };
    }
    const admin = await actor("ADMIN"),
      customer = await actor("CUSTOMER"),
      manager = await actor("RESTAURANT_MANAGER");
    const a = await actor("COURIER"),
      b = await actor("COURIER"),
      c = await actor("COURIER");
    const profile = await db.customerProfile.create({
      data: { userId: customer.user.id },
    });
    const restaurant = await db.restaurant.create({
      data: {
        name: "Reassignment test",
        city: "Kyiv",
        addressText: "Test",
        status: "ACTIVE",
      },
    });
    const order = await db.order.create({
      data: {
        publicCode: randomUUID(),
        customerId: profile.id,
        restaurantId: restaurant.id,
        paymentMethod: "CASH_ON_DELIVERY",
        currency: "UAH",
        deliveryAddressText: "Test",
        subtotalPrice: 100,
        totalPrice: 149,
        deliveryFee: 49,
        status: "READY_FOR_PICKUP",
      },
    });
    const path = `/admin/deliveries/orders/${order.id}/reassign`;
    await request(app.getHttpServer())
      .patch(`/deliveries/orders/${order.id}/assign-courier`)
      .set(admin.auth)
      .send({ courierProfileId: a.courier!.id })
      .expect(200);
    const conversation = await request(app.getHttpServer())
      .get(`/conversations/order/${order.id}`)
      .set(a.auth)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/conversations/${conversation.body.id}/messages`)
      .set(a.auth)
      .send({ body: "Before transfer" })
      .expect(201);
    const assigned = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    const body = {
      courierProfileId: b.courier!.id,
      expectedVersion: assigned.version,
      reason: "Courier vehicle unavailable",
    };
    await request(app.getHttpServer()).patch(path).send(body).expect(401);
    for (const denied of [customer, manager, a])
      await request(app.getHttpServer())
        .patch(path)
        .set(denied.auth)
        .send(body)
        .expect(403);
    const { ReassignCourierUseCase } =
      require("../src/modules/deliveries/application/use-cases/reassign-courier.use-case") as typeof import("../src/modules/deliveries/application/use-cases/reassign-courier.use-case");
    const { ADMIN_DELIVERY_REASSIGNMENT } =
      require("../src/modules/orders/application/ports/admin-delivery-reassignment.port") as typeof import("../src/modules/orders/application/ports/admin-delivery-reassignment.port");
    const { UNIT_OF_WORK } =
      require("../src/shared/application/unit-of-work.port") as typeof import("../src/shared/application/unit-of-work.port");
    const failing = new ReassignCourierUseCase(
      app.get(ADMIN_DELIVERY_REASSIGNMENT),
      app.get(UNIT_OF_WORK),
      {
        publishAll: async () => {
          throw new Error("outbox insert failed");
        },
      },
    );
    const beforeHistory = await db.orderStatusHistory.count({
      where: { orderId: order.id },
    });
    await expect(
      failing.execute({
        ...body,
        orderId: order.id,
        actorUserId: admin.user.id,
        actorRole: "ADMIN",
      }),
    ).rejects.toThrow("outbox insert failed");
    expect(
      (await db.order.findUniqueOrThrow({ where: { id: order.id } })).courierId,
    ).toBe(a.courier!.id);
    expect(
      (
        await db.courierProfile.findUniqueOrThrow({
          where: { id: b.courier!.id },
        })
      ).availabilityStatus,
    ).toBe("ONLINE");
    expect(
      (
        await db.courierProfile.findUniqueOrThrow({
          where: { id: a.courier!.id },
        })
      ).availabilityStatus,
    ).toBe("BUSY");
    expect(
      await db.orderStatusHistory.count({ where: { orderId: order.id } }),
    ).toBe(beforeHistory);
    const changed = await request(app.getHttpServer())
      .patch(path)
      .set(admin.auth)
      .send(body)
      .expect(200);
    expect(changed.body.courierId).toBe(b.courier!.id);
    expect(changed.body.version).toBe(assigned.version + 1);
    expect(
      (
        await db.courierProfile.findUniqueOrThrow({
          where: { id: a.courier!.id },
        })
      ).availabilityStatus,
    ).toBe("ONLINE");
    expect(
      (
        await db.courierProfile.findUniqueOrThrow({
          where: { id: b.courier!.id },
        })
      ).availabilityStatus,
    ).toBe("BUSY");
    await request(app.getHttpServer())
      .get(`/conversations/${conversation.body.id}/messages`)
      .set(a.auth)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/conversations/order/${order.id}`)
      .set(b.auth)
      .expect(200);
    const messages = await request(app.getHttpServer())
      .get(`/conversations/${conversation.body.id}/messages`)
      .set(b.auth)
      .expect(200);
    expect(JSON.stringify(messages.body)).toContain("Before transfer");
    await db.courierProfile.update({
      where: { id: c.courier!.id },
      data: { availabilityStatus: "OFFLINE" },
    });
    const historyCount = await db.orderStatusHistory.count({
      where: { orderId: order.id },
    });
    await request(app.getHttpServer())
      .patch(path)
      .set(admin.auth)
      .send({
        ...body,
        courierProfileId: c.courier!.id,
        expectedVersion: changed.body.version,
      })
      .expect(409);
    expect(
      await db.orderStatusHistory.count({ where: { orderId: order.id } }),
    ).toBe(historyCount);
    expect(
      (await db.order.findUniqueOrThrow({ where: { id: order.id } })).courierId,
    ).toBe(b.courier!.id);
    await db.courierProfile.update({
      where: { id: c.courier!.id },
      data: { availabilityStatus: "ONLINE" },
    });
    await db.courierProfile.update({
      where: { id: b.courier!.id },
      data: { profileStatus: "BLOCKED" },
    });
    const races = await Promise.all(
      [a, c].map((target) =>
        request(app.getHttpServer())
          .patch(path)
          .set(admin.auth)
          .send({
            ...body,
            courierProfileId: target.courier!.id,
            expectedVersion: changed.body.version,
          }),
      ),
    );
    expect(races.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(
      (
        await db.courierProfile.findUniqueOrThrow({
          where: { id: b.courier!.id },
        })
      ).availabilityStatus,
    ).toBe("OFFLINE");
    const current = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    const winner = [a, c].find(
      (actor) => actor.courier!.id === current.courierId,
    )!;
    const other = winner === a ? c : a;
    const pickupRace = await Promise.all([
      request(app.getHttpServer())
        .patch(path)
        .set(admin.auth)
        .send({
          ...body,
          courierProfileId: other.courier!.id,
          expectedVersion: current.version,
        }),
      request(app.getHttpServer())
        .patch(`/courier/deliveries/${order.id}/pick-up`)
        .set(winner.auth)
        .send({}),
    ]);
    expect(pickupRace.filter((result) => result.status === 200)).toHaveLength(
      1,
    );
    expect(
      pickupRace.every((result) => [200, 403, 409].includes(result.status)),
    ).toBe(true);
    const final = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    const finalCourier = [a, c].find(
      (actor) => actor.courier!.id === final.courierId,
    )!;
    if (final.status === "ASSIGNED_TO_COURIER")
      await request(app.getHttpServer())
        .patch(`/courier/deliveries/${order.id}/pick-up`)
        .set(finalCourier.auth)
        .send({})
        .expect(200);
    await request(app.getHttpServer())
      .patch(path)
      .set(admin.auth)
      .send({
        ...body,
        courierProfileId: b.courier!.id,
        expectedVersion: (
          await db.order.findUniqueOrThrow({ where: { id: order.id } })
        ).version,
      })
      .expect(409);
    for (const courier of [a, b, c])
      expect(
        await db.order.count({
          where: {
            courierId: courier.courier!.id,
            status: {
              in: ["ASSIGNED_TO_COURIER", "PICKED_UP", "DELIVERING", "PROBLEM"],
            },
          },
        }),
      ).toBeLessThanOrEqual(1);
  }, 30000);
});
