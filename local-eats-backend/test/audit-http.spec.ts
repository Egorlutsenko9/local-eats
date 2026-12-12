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
});
