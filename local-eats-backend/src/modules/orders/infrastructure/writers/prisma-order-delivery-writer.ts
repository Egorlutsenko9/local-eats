import { Inject } from "@nestjs/common";
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from "../../../../shared/domain/events/domain-event-publisher.port";
import { OrderStatusChangedEvent } from "../../domain/events/order-status-changed.event";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";
import { OrderPrismaMapper } from "../persistence/mappers/order-prisma.mapper";
import { OrderNotFoundError } from "../../domain/errors/order-not-found.error";
import type { OrderDeliveryWriter } from "../../application/ports/order-delivery-writer.port";
import type { OrderDeliveryView } from "../../application/ports/order-delivery-reader.port";

@Injectable()
export class PrismaOrderDeliveryWriter implements OrderDeliveryWriter {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(DOMAIN_EVENT_PUBLISHER)
    private readonly events: DomainEventPublisher,
  ) {}

  async assignCourier(
    orderId: string,
    courierProfileId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      const order = await this.loadOrder(orderId);
      const reserved = await this.prisma.courierProfile.updateMany({
        where: {
          id: courierProfileId,
          verificationStatus: "VERIFIED",
          profileStatus: "ACTIVE",
          availabilityStatus: "ONLINE",
          orders: {
            none: {
              status: {
                in: [
                  "ASSIGNED_TO_COURIER",
                  "PICKED_UP",
                  "DELIVERING",
                  "PROBLEM",
                ],
              },
            },
          },
        },
        data: { availabilityStatus: "BUSY" },
      });
      if (reserved.count !== 1)
        throw new ConflictException("Courier is no longer available");
      order.assignCourier(UUID.create(courierProfileId));
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }

  async unassignCourier(
    orderId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      const order = await this.loadOrder(orderId);
      await this.assertCourier(order.courierId?.value ?? null, actorUserId);
      order.unassignCourier();
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }

  async markPickedUp(
    orderId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      const order = await this.loadOrder(orderId);
      await this.assertCourier(order.courierId?.value ?? null, actorUserId);
      order.pickUp(new Date());
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }

  async startDelivering(
    orderId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      const order = await this.loadOrder(orderId);
      await this.assertCourier(order.courierId?.value ?? null, actorUserId);
      order.startDelivering();
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }

  async markDelivered(
    orderId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      const order = await this.loadOrder(orderId);
      await this.assertCourier(order.courierId?.value ?? null, actorUserId);
      order.markDelivered(new Date());
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }

  async markProblem(
    orderId: string,
    actorUserId: string,
    expectedVersion: number,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      await this.prisma
        .$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
      const order = await this.loadOrder(orderId);
      if (order.version !== expectedVersion)
        throw new ConflictException(
          "Delivery changed; reload before reporting",
        );
      await this.assertProblemActor(order, actorUserId);
      if (order.status === "PROBLEM")
        return { ...this.toView(orderId, order), version: order.version };
      order.markProblem();
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }
  async resumeAfterProblem(
    orderId: string,
    actorUserId: string,
  ): Promise<OrderDeliveryView> {
    return this.prisma.$transaction(async () => {
      await this.prisma
        .$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
      const actor = await this.prisma.user.findUnique({
        where: { id: actorUserId },
      });
      if (actor?.role !== "ADMIN")
        throw new ForbiddenException("Requires ADMIN role");
      const order = await this.loadOrder(orderId);
      // Legacy reports did not put the order in PROBLEM. Closing those reports
      // must not fabricate a fulfilment transition or reopen terminal orders.
      if (order.status !== "PROBLEM")
        return { ...this.toView(orderId, order), version: order.version };
      order.resumeAfterProblem();
      await this.saveDeliveryState(order, actorUserId);
      return this.toView(orderId, order);
    });
  }
  private async assertProblemActor(
    order: ReturnType<typeof OrderPrismaMapper.toDomain>,
    userId: string,
  ): Promise<void> {
    const actor = await this.prisma.user.findUnique({ where: { id: userId } });
    const canLogin =
      actor &&
      (actor.status === "ACTIVE" ||
        (actor.status === "BLOCKED" &&
          actor.blockedUntil &&
          actor.blockedUntil <= new Date()));
    if (!canLogin) throw new ForbiddenException("Account is unavailable");
    if (actor.role === "ADMIN") return;
    if (actor.role === "COURIER") {
      const courier = await this.prisma.courierProfile.findUnique({
        where: { userId },
      });
      if (courier?.id !== order.courierId?.value)
        throw new ForbiddenException("Courier assignment changed");
      return;
    }
    const customer = await this.prisma.customerProfile.findUnique({
      where: { id: order.customerId.value },
    });
    const staff = await this.prisma.restaurantStaff.count({
      where: { restaurantId: order.restaurantId.value, userId },
    });
    if (customer?.userId !== userId && !staff)
      throw new ForbiddenException("No current access to delivery");
  }
  private async assertCourier(
    courierId: string | null,
    actorUserId: string,
  ): Promise<void> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
    });
    const courier = courierId
      ? await this.prisma.courierProfile.findUnique({
          where: { id: courierId },
        })
      : null;
    if (actor?.role !== "ADMIN" && courier?.userId !== actorUserId)
      throw new ForbiddenException("Courier assignment changed");
  }
  private async loadOrder(orderId: string) {
    const raw = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: { select: { name: true } } },
    });
    if (!raw) throw new OrderNotFoundError();
    return OrderPrismaMapper.toDomain(raw);
  }

  private async saveDeliveryState(
    order: ReturnType<typeof OrderPrismaMapper.toDomain>,
    actorUserId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const previous = await tx.order.findUniqueOrThrow({
        where: { id: order.id.value },
      });
      const result = await tx.order.updateMany({
        where: { id: order.id.value, version: order.version },
        data: {
          version: { increment: 1 },
          courierId: order.courierId?.value ?? null,
          status: order.status,
          pickedUpAt: order.pickedUpAt,
          deliveredAt: order.deliveredAt,
        },
      });
      if (result.count !== 1)
        throw new ConflictException("Delivery changed; reload before retrying");
      await tx.orderStatusHistory.create({
        data: {
          id: randomUUID(),
          orderId: order.id.value,
          status: order.status,
          changedByUserId: actorUserId,
          comment: null,
        },
      });
      if (previous.status !== order.status)
        await this.events.publishAll([
          new OrderStatusChangedEvent(
            order.id.value,
            order.publicCode,
            order.customerId.value,
            order.restaurantId.value,
            previous.status as never,
            order.status,
            actorUserId,
          ),
        ]);
    });
  }

  private toView(
    orderId: string,
    order: ReturnType<typeof OrderPrismaMapper.toDomain>,
  ): OrderDeliveryView {
    return {
      version: order.version + 1,
      restaurantName: order.restaurantName,
      recipientName: order.recipientName,
      recipientPhone: order.recipientPhone,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotalPrice: order.subtotalPrice,
      totalPrice: order.totalPrice,
      deliveryFee: order.deliveryFee,
      serviceFee: order.serviceFee,
      orderId: order.id.value,
      publicCode: order.publicCode,
      customerId: order.customerId.value,
      customerUserId: order.customerId.value,
      restaurantId: order.restaurantId.value,
      courierId: order.courierId?.value ?? null,
      status: order.status,
      deliveryAddressText: order.deliveryAddressText,
      courierLocation: null,
      pickedUpAt: order.pickedUpAt,
      deliveredAt: order.deliveredAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
}
