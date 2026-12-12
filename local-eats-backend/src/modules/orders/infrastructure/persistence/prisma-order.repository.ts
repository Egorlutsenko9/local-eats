import { ConflictException } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { Order } from "../../domain/entities/order.entity";
import type {
  OrderRepository,
  OrderStatusHistoryInput,
  OrderListFilters,
} from "../../application/ports/order.repository.port";
import { OrderPrismaMapper } from "./mappers/order-prisma.mapper";
import { OrderItemPrismaMapper } from "./mappers/order-item-prisma.mapper";
import { randomUUID } from "node:crypto";

const ORDER_INCLUDE = {
  items: true,
  restaurant: { select: { name: true } },
} as const;

@Injectable()
export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByCheckoutKey(
    customerId: string,
    key: string,
  ): Promise<Order | null> {
    await this.prisma
      .$queryRaw`SELECT id FROM customer_profiles WHERE id = ${customerId} FOR UPDATE`;
    const row = await this.prisma.order.findUnique({
      where: { customerId_checkoutKey: { customerId, checkoutKey: key } },
      include: ORDER_INCLUDE,
    });
    return row ? OrderPrismaMapper.toDomain(row) : null;
  }
  async findExpiredDecisions(now: Date, limit: number): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: { status: "CREATED", restaurantDecisionDeadlineAt: { lte: now } },
      include: ORDER_INCLUDE,
      take: limit,
      orderBy: { restaurantDecisionDeadlineAt: "asc" },
    });
    return rows.map(OrderPrismaMapper.toDomain);
  }
  async findById(id: UUID): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({
      where: { id: id.value },
      include: ORDER_INCLUDE,
    });

    return row ? OrderPrismaMapper.toDomain(row) : null;
  }

  async findByPublicCode(publicCode: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({
      where: { publicCode },
      include: ORDER_INCLUDE,
    });

    return row ? OrderPrismaMapper.toDomain(row) : null;
  }

  async findManyByCustomerId(customerId: UUID): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: { customerId: customerId.value },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: "desc" },
    });

    return rows.map(OrderPrismaMapper.toDomain);
  }

  async findManyByRestaurantId(
    restaurantId: UUID,
    filters?: OrderListFilters,
  ): Promise<Order[]> {
    const rows = await this.prisma.order.findMany({
      where: {
        OR: [
          { paymentMethod: { not: "CARD_ONLINE" } },
          { paymentStatus: "PAID" },
        ],
        restaurantId: restaurantId.value,
        ...(filters?.status !== undefined ? { status: filters.status } : {}),
      },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: "desc" },
    });

    return rows.map(OrderPrismaMapper.toDomain);
  }

  async createWithItems(
    order: Order,
    historyEntry: OrderStatusHistoryInput,
  ): Promise<void> {
    const orderData = OrderPrismaMapper.toPersistence(order);
    const itemsData = order.items.map((item) =>
      OrderItemPrismaMapper.toPersistence(item),
    );

    await this.prisma.$transaction([
      this.prisma.order.create({ data: orderData }),
      ...itemsData.map((item) => this.prisma.orderItem.create({ data: item })),
      this.prisma.orderStatusHistory.create({
        data: {
          id: randomUUID(),
          orderId: order.id.value,
          status: historyEntry.status,
          changedByUserId: historyEntry.changedByUserId,
          comment: historyEntry.comment,
        },
      }),
    ]);
  }

  async saveWithHistory(
    order: Order,
    historyEntry: OrderStatusHistoryInput,
  ): Promise<void> {
    const data = OrderPrismaMapper.toPersistence(order);

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id: data.id, version: order.version },
        data: {
          version: { increment: 1 },
          status: data.status,
          paymentStatus: data.paymentStatus,
          restaurantComment: data.restaurantComment,
          cancellationReason: data.cancellationReason,
          acceptedAt: data.acceptedAt,
          readyAt: data.readyAt,
          cancelledAt: data.cancelledAt,
        },
      });
      if (result.count !== 1)
        throw new ConflictException("Order changed; reload before retrying");
      await tx.orderStatusHistory.create({
        data: {
          id: randomUUID(),
          orderId: order.id.value,
          status: historyEntry.status,
          changedByUserId: historyEntry.changedByUserId,
          comment: historyEntry.comment,
        },
      });
    });
  }
}
