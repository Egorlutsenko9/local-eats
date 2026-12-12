import type { Prisma } from "@prisma/client";
export function currentOrderAccess(userId: string): Prisma.OrderWhereInput {
  return {
    OR: [
      { customer: { userId } },
      {
        courier: { userId },
        status: {
          in: ["ASSIGNED_TO_COURIER", "PICKED_UP", "DELIVERING", "PROBLEM"],
        },
      },
      { restaurant: { staff: { some: { userId } } } },
    ],
  };
}
