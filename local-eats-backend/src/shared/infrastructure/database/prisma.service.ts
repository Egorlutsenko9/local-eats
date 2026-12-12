import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "@prisma/client";
import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

// PrismaClient is a const returned from a factory (getPrismaClientClass), not a
// plain class declaration. The cast is required for TypeScript to allow `extends`.
const PrismaBase = PrismaClient as unknown as new (options: {
  adapter: InstanceType<typeof PrismaPg>;
}) => PrismaClient;

@Injectable()
export class PrismaService
  extends PrismaBase
  implements OnModuleInit, OnModuleDestroy
{
  private readonly transactions =
    new AsyncLocalStorage<Prisma.TransactionClient>();
  constructor(configService: ConfigService) {
    const adapter = new PrismaPg({
      connectionString: configService.getOrThrow<string>("database.url"),
    });
    super({ adapter });
    const transaction = this.$transaction.bind(this);
    const transactions = this.transactions;
    const target = this;
    return new Proxy(this, {
      get(instance, property, receiver) {
        const active = transactions.getStore();
        if (property === "$transaction") {
          return async (
            work:
              | ((tx: Prisma.TransactionClient) => Promise<unknown>)
              | Promise<unknown>[],
          ) => {
            if (active) {
              if (typeof work === "function") return work(active);
              const results: unknown[] = [];
              for (const query of work) results.push(await query);
              return results;
            }
            if (Array.isArray(work)) return transaction(work as never);
            return transaction(
              async (tx) =>
                transactions.run(tx, () =>
                  typeof work === "function"
                    ? work(receiver)
                    : Promise.all(work),
                ),
              { maxWait: 10000, timeout: 30000 },
            );
          };
        }
        if (
          active &&
          property in active &&
          property !== "$connect" &&
          property !== "$disconnect"
        ) {
          const value = Reflect.get(active, property);
          return typeof value === "function" ? value.bind(active) : value;
        }
        const value = Reflect.get(instance, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  requireTransaction(): void {
    if (!this.transactions.getStore()) {
      throw new Error("An active UnitOfWork is required before this operation");
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
