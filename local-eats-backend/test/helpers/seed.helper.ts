import { randomUUID } from "crypto";
import { hash } from "bcrypt";
import { getRestaurantServiceFee } from "../../src/shared/domain/pricing/restaurant-pricing";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

let prisma: PrismaClient | null = null;
let fixtureRestaurantId: string | null = null;

export function getTestPrisma(): PrismaClient {
  if (!prisma) {
    const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
    if (
      !url ||
      !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
      !new URL(url).pathname.endsWith("_test")
    )
      throw new Error(
        "Use an explicitly isolated local *_test database for e2e tests",
      );
    const adapter = new PrismaPg({ connectionString: url });
    prisma = new (PrismaClient as any)({ adapter }) as PrismaClient;
  }
  return prisma;
}

export async function disconnectTestPrisma(): Promise<void> {
  if (prisma) {
    await (prisma as any).$disconnect();
    prisma = null;
  }
}

export async function findRestaurantByName(name: string) {
  if (name === "Seed Bistro" && fixtureRestaurantId)
    return getTestPrisma().restaurant.findUnique({
      where: { id: fixtureRestaurantId },
    });
  return getTestPrisma().restaurant.findFirst({ where: { name } });
}

export async function findMenuItemByName(restaurantId: string, name: string) {
  return getTestPrisma().menuItem.findFirst({
    where: { restaurantId, name },
  });
}

export async function findCustomerProfileByEmail(email: string) {
  const user = await getTestPrisma().user.findUnique({ where: { email } });
  if (!user) return null;
  return getTestPrisma().customerProfile.findUnique({
    where: { userId: user.id },
  });
}

export async function findCustomerAddress(customerId: string) {
  return getTestPrisma().customerAddress.findFirst({ where: { customerId } });
}

export async function findCourierProfileByEmail(email: string) {
  const user = await getTestPrisma().user.findUnique({ where: { email } });
  if (!user) return null;
  return getTestPrisma().courierProfile.findUnique({
    where: { userId: user.id },
  });
}

export async function ensureE2EFixtures(): Promise<void> {
  const db = getTestPrisma();
  const passwordHash = await hash("Password123!", 4);
  const users: Record<string, string> = {};
  for (const [key, role] of Object.entries({
    admin: "ADMIN",
    customer: "CUSTOMER",
    manager: "RESTAURANT_MANAGER",
    courier: "COURIER",
  } as const)) {
    const row = await db.user.upsert({
      where: { email: `${key}@localeats.test` },
      create: {
        email: `${key}@localeats.test`,
        passwordHash,
        role,
        status: "ACTIVE",
      },
      update: { passwordHash, role, status: "ACTIVE", blockedUntil: null },
    });
    users[key] = row.id;
  }
  const customer = await db.customerProfile.upsert({
    where: { userId: users.customer },
    create: { userId: users.customer, displayName: "E2E Customer" },
    update: {},
  });
  if (
    !(await db.customerAddress.findFirst({
      where: { customerId: customer.id },
    }))
  )
    await db.customerAddress.create({
      data: {
        customerId: customer.id,
        city: "Kyiv",
        street: "Test",
        building: "1",
        isDefault: true,
      },
    });
  await db.courierProfile.upsert({
    where: { userId: users.courier },
    create: {
      userId: users.courier,
      displayName: "E2E Courier",
      verificationStatus: "VERIFIED",
      profileStatus: "ACTIVE",
      availabilityStatus: "ONLINE",
    },
    update: {
      verificationStatus: "VERIFIED",
      profileStatus: "ACTIVE",
      availabilityStatus: "ONLINE",
    },
  });
  const restaurant = await db.restaurant.create({
    data: {
      name: "Seed Bistro",
      city: "Kyiv",
      addressText: `E2E ${randomUUID()}`,
      status: "ACTIVE",
      verificationStatus: "VERIFIED",
      cuisine: "Українська",
      minOrderAmount: 0,
    },
  });
  fixtureRestaurantId = restaurant.id;
  await db.restaurantStaff.create({
    data: { restaurantId: restaurant.id, userId: users.manager, role: "OWNER" },
  });
  const category = await db.menuCategory.create({
    data: { restaurantId: restaurant.id, name: "E2E Menu" },
  });
  for (const [name, status, price] of [
    ["Borsch", "AVAILABLE", 9.99],
    ["Varenyky", "AVAILABLE", 12.99],
    ["Holubtsi", "UNAVAILABLE", 14.99],
    ["Secret Special", "HIDDEN", 18.99],
  ] as const) {
    await db.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: category.id,
        name,
        status,
        price,
      },
    });
  }
}
export async function quotedOrder<
  T extends {
    restaurantId?: string;
    items?: Array<{ menuItemId: string; quantity: number }>;
  },
>(input: T) {
  const items = await getTestPrisma().menuItem.findMany({
    where: { id: { in: input.items?.map((item) => item.menuItemId) ?? [] } },
  });
  const cents = (input.items ?? []).reduce(
    (sum, item) =>
      sum +
      Math.round(
        Number(items.find((row) => row.id === item.menuItemId)?.price ?? 0) *
          100,
      ) *
        item.quantity,
    0,
  );
  return {
    ...input,
    expectedTotal:
      (cents + 4900 + 100 * getRestaurantServiceFee(input.restaurantId ?? "")) /
      100,
    checkoutKey: randomUUID(),
    catalogVersion: input.restaurantId
      ? ((
          await getTestPrisma().catalogRevision.findUnique({
            where: { restaurantId: input.restaurantId },
          })
        )?.version ?? 0)
      : 0,
    recipientName: "E2E Recipient",
    recipientPhone: "+380501234567",
  };
}
