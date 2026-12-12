import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import { OrderStatus } from "../../domain/enums/order-status.enum";
import type {
  OrderDeliveryReader,
  OrderDeliveryView,
} from "../../application/ports/order-delivery-reader.port";

const ACTIVE_DELIVERY_STATUSES: OrderStatus[] = [
  OrderStatus.ASSIGNED_TO_COURIER,
  OrderStatus.PICKED_UP,
  OrderStatus.DELIVERING,
  OrderStatus.PROBLEM,
];

@Injectable()
export class PrismaOrderDeliveryReader implements OrderDeliveryReader {
  constructor(private readonly prisma: PrismaService) {}

  async findAvailable(): Promise<OrderDeliveryView[]> {
    const rows = await this.prisma.order.findMany({
      where: { status: "READY_FOR_PICKUP", courierId: null },
      include: {
        restaurant: { select: { name: true } },
        customer: { select: { userId: true } },
      },
      orderBy: { readyAt: "asc" },
      take: 100,
    });
    return rows.map((row) => this.toView(row, null));
  }
  async findHistory(courierProfileId: string): Promise<OrderDeliveryView[]> {
    const rows = await this.prisma.order.findMany({
      where: { courierId: courierProfileId, status: "DELIVERED" },
      include: {
        restaurant: { select: { name: true } },
        customer: { select: { userId: true } },
      },
      orderBy: { deliveredAt: "desc" },
      take: 100,
    });
    return rows.map((row) => this.toView(row, null));
  }
  async findById(orderId: string): Promise<OrderDeliveryView | null> {
    const row = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { name: true } },
        customer: { select: { userId: true } },
      },
    });
    if (!row) return null;

    const courierLocation = await this.getCourierLocation(
      row.courierId ?? null,
    );
    return this.toView(row, courierLocation);
  }

  async findActiveDeliveryByCourierId(
    courierProfileId: string,
  ): Promise<OrderDeliveryView | null> {
    const row = await this.prisma.order.findFirst({
      where: {
        courierId: courierProfileId,
        status: { in: ACTIVE_DELIVERY_STATUSES },
      },
      include: {
        restaurant: { select: { name: true } },
        customer: { select: { userId: true } },
      },
    });
    if (!row) return null;

    const courierLocation = await this.getCourierLocation(
      row.courierId ?? null,
    );
    return this.toView(row, courierLocation);
  }

  private async getCourierLocation(
    courierProfileId: string | null,
  ): Promise<{ latitude: number; longitude: number } | null> {
    if (!courierProfileId) {
      return null;
    }

    const result = await this.prisma.$queryRaw<
      Array<{ latitude: number | null; longitude: number | null }>
    >`
            SELECT
                ST_Y(current_location::geometry) AS latitude,
                ST_X(current_location::geometry) AS longitude
            FROM courier_profiles
            WHERE id = ${courierProfileId}
            LIMIT 1
        `;

    const location = result[0];
    if (
      !location ||
      location.latitude === null ||
      location.longitude === null
    ) {
      return null;
    }

    return {
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
    };
  }

  private toView(
    row: any,
    courierLocation: { latitude: number; longitude: number } | null,
  ): OrderDeliveryView {
    return {
      version: row.version,
      restaurantName: row.restaurant?.name,
      recipientName: row.recipientName,
      recipientPhone: row.recipientPhone,
      paymentMethod: row.paymentMethod,
      paymentStatus: row.paymentStatus,
      subtotalPrice: Number(row.subtotalPrice),
      totalPrice: Number(row.totalPrice),
      deliveryFee: Number(row.deliveryFee),
      serviceFee: Number(row.serviceFee),
      orderId: row.id,
      publicCode: row.publicCode,
      customerId: row.customerId,
      customerUserId: row.customer?.userId ?? row.customerId,
      restaurantId: row.restaurantId,
      courierId: row.courierId ?? null,
      status: row.status as OrderStatus,
      deliveryAddressText: row.deliveryAddressText,
      courierLocation,
      pickedUpAt: row.pickedUpAt ?? null,
      deliveredAt: row.deliveredAt ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
