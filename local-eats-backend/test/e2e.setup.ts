import { ensureE2EFixtures, disconnectTestPrisma } from "./helpers/seed.helper";
if (!process.env.DATABASE_URL_TEST)
  throw new Error("DATABASE_URL_TEST is required for isolated e2e tests");
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
if (!process.env.AUDIT_REDIS_PORT)
  throw new Error("AUDIT_REDIS_PORT must identify disposable isolated Redis");
process.env.REDIS_HOST = "127.0.0.1";
process.env.REDIS_PORT = process.env.AUDIT_REDIS_PORT;
process.env.REDIS_KEY_PREFIX = `e2e-${process.pid}-${Date.now()}`;
process.env.JWT_ACCESS_SECRET = "e2e-access-secret-at-least-32-characters";
process.env.JWT_REFRESH_SECRET = "e2e-refresh-secret-at-least-32-characters";
process.env.MOCK_PAYMENTS_ENABLED = "true";
process.env.MOCK_PAYMENT_WEBHOOK_SECRET =
  "e2e-mock-signature-at-least-32-characters";
beforeAll(async () => {
  await ensureE2EFixtures();
}, 30000);
afterAll(async () => {
  await disconnectTestPrisma();
});
