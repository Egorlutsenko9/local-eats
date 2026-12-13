import { CreatePaymentUseCase } from "../src/modules/payments/application/use-cases/create-payment/create-payment.use-case";
import { PaymentProviderSelector } from "../src/modules/payments/application/services/payment-provider-selector";
import { MarkPaymentPaidUseCase } from "../src/modules/payments/application/use-cases/mark-payment-paid/mark-payment-paid.use-case";
import { PrismaOrderPaymentReader } from "../src/modules/payments/infrastructure/readers/prisma-order-payment-reader";
import { UUID } from "../src/shared/domain/value-objects/uuid.vo";
import { Client } from "pg";
import { randomUUID } from "crypto";
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from "fs";
import { join, resolve } from "path";
import { execFileSync } from "child_process";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../src/shared/infrastructure/database/prisma.service";
import { PrismaPaymentAttemptLedger } from "../src/modules/payments/infrastructure/persistence/prisma-payment-attempt-ledger";
import { PrismaUnitOfWork } from "../src/shared/infrastructure/database/prisma-unit-of-work";
import { PrismaPaymentRepository } from "../src/modules/payments/infrastructure/persistence/prisma-payment.repository";
import { PrismaOrderPaymentWriter } from "../src/modules/payments/infrastructure/readers/prisma-order-payment-writer";
import { DurableDomainEventPublisher } from "../src/shared/infrastructure/events/durable-domain-event-publisher";
import { RefundPaymentUseCase } from "../src/modules/payments/application/use-cases/refund-payment/refund-payment.use-case";
import { PaymentWorkflowWorker } from "../src/modules/payments/application/services/payment-workflow.worker";
import { MockCardPaymentProvider } from "../src/modules/payments/infrastructure/providers/mock-card-payment.provider";
import { CashPaymentProvider } from "../src/modules/payments/infrastructure/providers/cash-payment.provider";
import { readdirSync } from "fs";
const source = process.env.AUDIT_DATABASE_URL;
if (
  !source ||
  !["localhost", "127.0.0.1"].includes(new URL(source).hostname) ||
  !new URL(source).pathname.endsWith("_test")
)
  throw new Error("Disposable local AUDIT_DATABASE_URL required");
const database = `localeats_upgrade_${randomUUID().replaceAll("-", "")}_test`;
const url = new URL(source);
url.pathname = "/" + database;
const parent = new Client({ connectionString: source });
const sql = new Client({ connectionString: url.toString() });
const temp = mkdtempSync(resolve(".audit-upgrade-"));
const migrations = resolve("prisma/migrations");
const names = readdirSync(migrations)
  .filter((name) => /^\d/.test(name))
  .sort();
const config = join(temp, "prisma.config.ts");
writeFileSync(
  config,
  `import {defineConfig} from 'prisma/config';export default defineConfig({schema:${JSON.stringify(resolve("prisma/schema.prisma"))},migrations:{path:${JSON.stringify(join(temp, "migrations"))}},datasource:{url:process.env.DATABASE_URL!}});`,
);
mkdirSync(join(temp, "migrations"));
cpSync(
  join(migrations, "migration_lock.toml"),
  join(temp, "migrations/migration_lock.toml"),
);
function deploy(from: number, to: number, connection = url.toString()) {
  for (const name of names.slice(from, to))
    cpSync(join(migrations, name), join(temp, "migrations", name), {
      recursive: true,
    });
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/prisma/build/index.js"),
      "migrate",
      "deploy",
      "--config",
      config,
    ],
    {
      env: { ...process.env, DATABASE_URL: connection },
      stdio: "pipe",
      timeout: 60000,
    },
  );
}
const records: Array<{
  id: string;
  orderId: string;
  provider: string;
  status: string;
  ref: string | null;
  amount: string;
  currency: string;
}> = [];
async function seed(
  provider: string,
  status: string,
  ref: string | null,
  currency = "EUR",
  target = sql,
) {
  const user = randomUUID(),
    customer = randomUUID(),
    restaurant = randomUUID(),
    orderId = randomUUID(),
    id = randomUUID();
  await target.query(
    `INSERT INTO users(id,role,updated_at) VALUES($1,'CUSTOMER',now());`,
    [user],
  );
  await target.query(
    `INSERT INTO customer_profiles(id,user_id,updated_at) VALUES($1,$2,now())`,
    [customer, user],
  );
  await target.query(
    `INSERT INTO restaurants(id,name,city,address_text,updated_at) VALUES($1,'Legacy','Kyiv','Test',now())`,
    [restaurant],
  );
  await target.query(
    `INSERT INTO orders(id,public_code,customer_id,restaurant_id,payment_method,payment_status,currency,delivery_address_text,subtotal_price,total_price,updated_at) VALUES($1,$1,$2,$3,'CASH_ON_DELIVERY',$4,$5,'Test',123.45,123.45,now())`,
    [orderId, customer, restaurant, status, currency],
  );
  await target.query(
    `INSERT INTO payments(id,order_id,provider,status,provider_payment_id,amount,currency,updated_at) VALUES($1,$2,$3,$4,$5,123.45,$6,now())`,
    [id, orderId, provider, status, ref, currency],
  );
  const row = {
    id,
    orderId,
    provider,
    status,
    ref,
    amount: "123.45",
    currency,
  };
  if (target === sql) records.push(row);
  return row;
}
let db: PrismaService;
beforeAll(async () => {
  await parent.connect();
  await parent.query(`CREATE DATABASE "${database}"`);
  await sql.connect();
  deploy(0, 2); // Genuine original schema: no payment_attempts table exists here.
  for (const status of ["PAID", "PENDING", "FAILED", "CANCELLED", "REFUNDED"]) {
    await seed("MOCK", status, "legacy_" + status);
    await seed("CASH", status, null, "USD");
  }
  await seed("MOCK", "PAID", null);
  await seed("MOCK", "PAID", "ambiguous_legacy_ref");
  await seed("MOCK", "PAID", "ambiguous_legacy_ref");
  await seed("MOCK", "PENDING", null);
  await seed("STRIPE", "PAID", "external_recorded_ref");
  deploy(2, 9); // Existing delivered nine-migration candidate.
  await seed("MOCK", "PAID", "legacy_inserted_at_nine");
  const late = await seed("MOCK", "PAID", "legacy_verified_late");
  const lateAttempt = randomUUID();
  await sql.query(
    `INSERT INTO payment_attempts(id,payment_id,idempotency_key,status,provider_payment_id,amount,currency,expires_at,updated_at) VALUES($1,$2,'existing-attempt','PAID',$3,123.45,'EUR',now(),now())`,
    [lateAttempt, late.id, late.ref],
  );
  await sql.query(
    `INSERT INTO mock_provider_transactions(id,attempt_id,payment_id,amount,currency,status,updated_at) VALUES($1,$2,$3,123.45,'EUR','FAILED',now())`,
    [late.ref, lateAttempt, late.id],
  );
  await sql.query(
    `INSERT INTO payment_callbacks(event_id,attempt_id,status) VALUES($1,$2,'PAID')`,
    [randomUUID(), lateAttempt],
  );
  deploy(9, names.length); // Only new additive correction(s).
  deploy(9, names.length); // Migration engine replay is a no-op; imports stay unique.
  db = new PrismaService(
    new ConfigService({ database: { url: url.toString() } }),
  );
  await db.$connect();
}, 120000);
afterAll(async () => {
  await db?.$disconnect();
  await sql.end();
  await parent.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await parent.end();
  rmSync(temp, { recursive: true, force: true });
}, 30000);
it("backfills genuine pre-upgrade rows without changing identifiers, settlement facts, refs or money", async () => {
  for (const row of records) {
    const summary = await db.payment.findUniqueOrThrow({
      where: { id: row.id },
    });
    const historicalOrder = await db.order.findUniqueOrThrow({
      where: { id: row.orderId },
    });
    expect(historicalOrder.catalogVersion).toBeNull();
    expect(
      (
        await db.catalogRevision.findUniqueOrThrow({
          where: { restaurantId: historicalOrder.restaurantId },
        })
      ).version,
    ).toBe(0);
    expect([
      summary.orderId,
      summary.provider,
      summary.status,
      summary.providerPaymentId,
      String(summary.amount),
      summary.currency,
    ]).toEqual([
      row.orderId,
      row.provider,
      row.status,
      row.ref,
      "123.45",
      row.currency,
    ]);
    const attempts = await db.paymentAttempt.findMany({
      where: { paymentId: row.id },
    });
    expect(attempts).toHaveLength(1);
    expect([
      attempts[0].status,
      attempts[0].providerPaymentId,
      String(attempts[0].amount),
      attempts[0].currency,
    ]).toEqual([row.status, row.ref, "123.45", row.currency]);
    expect(
      await db.paymentOperation.count({
        where: { attemptId: attempts[0].id, kind: "CREATE" },
      }),
    ).toBe(0);
  }
});
it("refunds supported legacy CASH/MOCK only after adapter acknowledgement and explicitly rejects unknown evidence", async () => {
  const ledger = new PrismaPaymentAttemptLedger(db),
    uow = new PrismaUnitOfWork(db),
    payments = new PrismaPaymentRepository(db),
    orders = new PrismaOrderPaymentWriter(db),
    events = new DurableDomainEventPublisher(db);
  const refunds = new RefundPaymentUseCase(
    payments,
    orders,
    events,
    uow,
    ledger,
  );
  const mock = new MockCardPaymentProvider(
    new ConfigService({
      MOCK_PAYMENTS_ENABLED: "true",
      MOCK_PAYMENT_WEBHOOK_SECRET: "upgrade-only-secret-at-least-32-characters",
    }),
    db,
  );
  const worker = new PaymentWorkflowWorker(
    ledger,
    [mock, new CashPaymentProvider()],
    payments,
    orders,
    events,
    uow,
    { executeVerified: async () => {} } as never,
  );
  for (const row of records.filter((row) => row.status === "PAID")) {
    const input = {
      paymentId: row.id,
      actorUserId: randomUUID(),
      reason: null,
    };
    if (
      row.provider === "STRIPE" ||
      (row.provider === "MOCK" &&
        (!row.ref || row.ref === "ambiguous_legacy_ref"))
    ) {
      await expect(refunds.execute(input)).rejects.toMatchObject({
        status: 409,
      });
      expect(
        await db.paymentOperation.count({
          where: { attempt: { paymentId: row.id }, kind: "REFUND" },
        }),
      ).toBe(0);
    } else {
      await refunds.execute(input);
      expect(
        await db.paymentOperation.count({
          where: { attempt: { paymentId: row.id }, kind: "REFUND" },
        }),
      ).toBe(1);
      expect(
        (await db.payment.findUniqueOrThrow({ where: { id: row.id } })).status,
      ).toBe("PAID");
      await worker.tick(new Date(), 100);
      expect(
        (await db.payment.findUniqueOrThrow({ where: { id: row.id } })).status,
      ).toBe("REFUNDED");
      expect(
        (
          await db.paymentAttempt.findFirstOrThrow({
            where: { paymentId: row.id },
          })
        ).status,
      ).toBe("REFUNDED");
      if (row.provider === "MOCK")
        expect(
          (
            await db.mockProviderTransaction.findUniqueOrThrow({
              where: { id: row.ref! },
            })
          ).status,
        ).toBe("REFUNDED");
    }
  }
  const missing = await seed("CASH", "PAID", null);
  await expect(
    refunds.execute({
      paymentId: missing.id,
      actorUserId: randomUUID(),
      reason: null,
    }),
  ).rejects.toMatchObject({ status: 409 });
  await db.paymentAttempt.create({
    data: {
      paymentId: missing.id,
      idempotencyKey: "inconsistent",
      status: "REFUNDED",
      amount: 123.45,
      currency: "EUR",
      expiresAt: new Date(),
    },
  });
  await expect(
    refunds.execute({
      paymentId: missing.id,
      actorUserId: randomUUID(),
      reason: null,
    }),
  ).rejects.toMatchObject({ status: 409 });
});

it("deploys all migrations fresh and completes a new CASH collection/refund through the real adapters", async () => {
  const freshName = database.replace("_test", "_fresh_test"),
    freshUrl = new URL(source!);
  freshUrl.pathname = "/" + freshName;
  await parent.query(`CREATE DATABASE "${freshName}"`);
  const client = new Client({ connectionString: freshUrl.toString() });
  let fresh: PrismaService | undefined;
  try {
    deploy(0, names.length, freshUrl.toString());
    await client.connect();
    expect(
      (
        await client.query(
          "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL",
        )
      ).rows[0].count,
    ).toBe(String(names.length));
    const row = await seed("CASH", "PENDING", null, "UAH", client);
    fresh = new PrismaService(
      new ConfigService({ database: { url: freshUrl.toString() } }),
    );
    await fresh.$connect();
    const repository = new PrismaPaymentRepository(fresh),
      ledger = new PrismaPaymentAttemptLedger(fresh),
      uow = new PrismaUnitOfWork(fresh),
      orders = new PrismaOrderPaymentWriter(fresh),
      events = new DurableDomainEventPublisher(fresh);
    const payment = (await repository.findById(UUID.create(row.id)))!;
    await uow.run(() => ledger.open(payment, "fresh-purchase"));
    const paid = new MarkPaymentPaidUseCase(
      repository,
      orders,
      events,
      uow,
      ledger,
      new PrismaOrderPaymentReader(fresh),
    );
    await paid.execute({
      paymentId: row.id,
      providerPaymentId: null,
      paidAt: null,
    });
    const refunds = new RefundPaymentUseCase(
      repository,
      orders,
      events,
      uow,
      ledger,
    );
    await refunds.execute({
      paymentId: row.id,
      actorUserId: randomUUID(),
      reason: null,
    });
    const worker = new PaymentWorkflowWorker(
      ledger,
      [new CashPaymentProvider()],
      repository,
      orders,
      events,
      uow,
      { executeVerified: async () => {} } as never,
    );
    await worker.tick();
    expect(
      (await fresh.payment.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe("REFUNDED");
    expect(
      (
        await fresh.paymentAttempt.findFirstOrThrow({
          where: { paymentId: row.id },
        })
      ).status,
    ).toBe("REFUNDED");
  } finally {
    await fresh?.$disconnect();
    await client.end();
    await parent.query(`DROP DATABASE IF EXISTS "${freshName}" WITH (FORCE)`);
  }
}, 60000);

it("does not create a new provider charge for an ambiguous legacy PENDING payment and explicitly requires reconciliation", async () => {
  const ledger = new PrismaPaymentAttemptLedger(db),
    uow = new PrismaUnitOfWork(db),
    repo = new PrismaPaymentRepository(db),
    events = new DurableDomainEventPublisher(db),
    orders = new PrismaOrderPaymentWriter(db);
  const create = new CreatePaymentUseCase(
    repo,
    new PrismaOrderPaymentReader(db),
    orders,
    events,
    new PaymentProviderSelector(),
    uow,
    ledger,
  );
  for (const row of records.filter(
    (row) => row.provider === "MOCK" && row.status === "PENDING",
  )) {
    const order = await db.order.findUniqueOrThrow({
      where: { id: row.orderId },
      include: { customer: true },
    });
    if (!row.ref) {
      await expect(
        create.execute({
          orderId: row.orderId,
          currentUserId: order.customer.userId,
          idempotencyKey: "retry-with-new-key",
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect((await ledger.list(row.id))[0].reconciliationRequired).toBe(true);
      expect(
        await db.mockProviderTransaction.count({
          where: { paymentId: row.id },
        }),
      ).toBe(0);
    } else {
      await create.execute({
        orderId: row.orderId,
        currentUserId: order.customer.userId,
        idempotencyKey: "retry-known-reference",
      });
      expect(
        await db.paymentOperation.count({
          where: { attempt: { paymentId: row.id }, kind: "RECONCILE" },
        }),
      ).toBe(1);
    }
    expect(
      await db.paymentOperation.count({
        where: { attempt: { paymentId: row.id }, kind: "CREATE" },
      }),
    ).toBe(0);
    expect(
      await db.paymentAttempt.count({ where: { paymentId: row.id } }),
    ).toBe(1);
  }
});
