import {
  Inject,
  Injectable,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { AdminDeliveryReassignment } from "../../application/ports/admin-delivery-reassignment.port";
import {
  ORDER_DELIVERY_READER,
  type OrderDeliveryReader,
  type OrderDeliveryView,
} from "../../application/ports/order-delivery-reader.port";
const active = [
  "ASSIGNED_TO_COURIER",
  "PICKED_UP",
  "DELIVERING",
  "PROBLEM",
] as const;
@Injectable()
export class PrismaAdminDeliveryReassignment implements AdminDeliveryReassignment {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ORDER_DELIVERY_READER) private readonly reader: OrderDeliveryReader,
  ) {}
  async listAssigned() {
    const rows = await this.prisma.order.findMany({
      where: {
        status: "ASSIGNED_TO_COURIER",
        pickedUpAt: null,
        courierId: { not: null },
      },
      orderBy: { updatedAt: "asc" },
      take: 100,
    });
    const views: OrderDeliveryView[] = [];
    for (const row of rows) {
      const view = await this.reader.findById(row.id);
      if (view) views.push(view);
    }
    return views;
  }
  async reassign(input: Parameters<AdminDeliveryReassignment["reassign"]>[0]) {
    return this.prisma.$transaction(async () => {
      const actor = await this.prisma.user.findUnique({
        where: { id: input.actorUserId },
      });
      if (actor?.role !== "ADMIN")
        throw new ForbiddenException("Requires ADMIN role");
      // Order first: the same lock/CAS governs pickup and every competing transfer.
      await this.prisma
        .$queryRaw`SELECT id FROM orders WHERE id=${input.orderId} FOR UPDATE`;
      const order = await this.prisma.order.findUnique({
        where: { id: input.orderId },
      });
      if (
        !order ||
        order.status !== "ASSIGNED_TO_COURIER" ||
        order.pickedUpAt ||
        order.version !== input.expectedVersion ||
        !order.courierId ||
        order.courierId === input.courierProfileId
      )
        throw new ConflictException(
          "Assignment changed or pickup already started",
        );
      // Lock both courier rows in deterministic order before touching capacity.
      const ids = [order.courierId, input.courierProfileId].sort();
      for (const id of ids)
        await this.prisma
          .$queryRaw`SELECT id FROM courier_profiles WHERE id=${id} FOR UPDATE`;
      const reserved = await this.prisma.courierProfile.updateMany({
        where: {
          id: input.courierProfileId,
          verificationStatus: "VERIFIED",
          profileStatus: "ACTIVE",
          availabilityStatus: "ONLINE",
          user: {
            role: "COURIER",
            OR: [
              { status: "ACTIVE" },
              { status: "BLOCKED", blockedUntil: { lte: new Date() } },
            ],
          },
          orders: { none: { status: { in: [...active] } } },
        },
        data: { availabilityStatus: "BUSY" },
      });
      if (reserved.count !== 1)
        throw new ConflictException("New courier is unavailable");
      const changed = await this.prisma.order.updateMany({
        where: {
          id: order.id,
          version: input.expectedVersion,
          status: "ASSIGNED_TO_COURIER",
          courierId: order.courierId,
          pickedUpAt: null,
        },
        data: { courierId: input.courierProfileId, version: { increment: 1 } },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          "Assignment changed; reload before retrying",
        );
      await this.prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: order.status,
          changedByUserId: input.actorUserId,
          comment: `Reassigned ${order.courierId} -> ${input.courierProfileId}: ${input.reason}`,
        },
      });
      const old = await this.prisma.courierProfile.findUniqueOrThrow({
        where: { id: order.courierId },
        include: { user: true },
      });
      const count = await this.prisma.order.count({
        where: { courierId: old.id, status: { in: [...active] } },
      });
      if (count === 0) {
        const login =
          old.user.status === "ACTIVE" ||
          (old.user.status === "BLOCKED" &&
            !!old.user.blockedUntil &&
            old.user.blockedUntil <= new Date());
        const online =
          old.profileStatus === "ACTIVE" &&
          old.verificationStatus === "VERIFIED" &&
          old.user.role === "COURIER" &&
          login;
        await this.prisma.courierProfile.update({
          where: { id: old.id },
          data: { availabilityStatus: online ? "ONLINE" : "OFFLINE" },
        });
      }
      await this.prisma
        .$executeRaw`UPDATE courier_profiles SET current_location=NULL WHERE id=${input.courierProfileId}`;
      return (await this.reader.findById(order.id))!;
    });
  }
}
