import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import {
  DEFAULT_DELIVERY_FEE,
  getRestaurantServiceFee,
  getRestaurantWorkingHoursFallback,
} from "../../../../shared/domain/pricing/restaurant-pricing";
import type {
  PublicRestaurantQuery,
  PublicRestaurantView,
} from "../../application/ports/public-restaurant-query.port";
type WorkingHourRow = {
  opensAt: string | null;
  closesAt: string | null;
  isClosed: boolean;
};

function buildWorkingHoursLabel(
  restaurantId: string,
  hours: WorkingHourRow[],
): string {
  const openHours = hours.filter((h) => !h.isClosed && h.opensAt && h.closesAt);
  if (openHours.length === 0) {
    return getRestaurantWorkingHoursFallback(restaurantId);
  }

  const starts = openHours.map((h) => h.opensAt!);
  const ends = openHours.map((h) => h.closesAt!);
  const minStart = [...starts].sort()[0];
  const maxEnd = [...ends].sort().slice(-1)[0];
  return `${minStart}-${maxEnd}`;
}

@Injectable()
export class PrismaPublicRestaurantQuery implements PublicRestaurantQuery {
  constructor(private readonly prisma: PrismaService) {}
  async list(): Promise<PublicRestaurantView[]> {
    const rows = await this.prisma.restaurant.findMany({
      where: {
        status: "ACTIVE",
        verificationStatus: "VERIFIED",
      },
      orderBy: [{ ratingAvg: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        coverUrl: true,
        ratingAvg: true,
        cuisine: true,
        minOrderAmount: true,
        city: true,
        workingHours: {
          select: {
            opensAt: true,
            closesAt: true,
            isClosed: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      cuisine: row.cuisine,
      ratingAvg: row.ratingAvg ?? 0,
      minOrderAmount: Number(row.minOrderAmount),
      priceTier: "$$",
      deliveryTime: "20-40 хв",
      coverUrl: row.coverUrl,
      tags: [],
      deliveryFee: DEFAULT_DELIVERY_FEE,
      serviceFee: getRestaurantServiceFee(row.id),
      workingHours: buildWorkingHoursLabel(row.id, row.workingHours),
    }));
  }
}
