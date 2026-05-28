import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/infrastructure/database/prisma.service';
import { OrderStatus } from '../../domain/enums/order-status.enum';
import type { OrderDeliveryReader, OrderDeliveryView } from '../../application/ports/order-delivery-reader.port';

const ACTIVE_DELIVERY_STATUSES: OrderStatus[] = [
    OrderStatus.ASSIGNED_TO_COURIER,
    OrderStatus.PICKED_UP,
    OrderStatus.DELIVERING,
];

@Injectable()
export class PrismaOrderDeliveryReader implements OrderDeliveryReader {
    constructor(private readonly prisma: PrismaService) {}

    async findById(orderId: string): Promise<OrderDeliveryView | null> {
        const row = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { customer: { select: { userId: true } } },
        });
        if (!row) return null;

        const courierLocation = await this.getCourierLocation(row.courierId ?? null);
        return this.toView(row, courierLocation);
    }

    async findActiveDeliveryByCourierId(courierProfileId: string): Promise<OrderDeliveryView | null> {
        const row = await this.prisma.order.findFirst({
            where: {
                courierId: courierProfileId,
                status: { in: ACTIVE_DELIVERY_STATUSES },
            },
            include: { customer: { select: { userId: true } } },
        });
        if (!row) return null;

        const courierLocation = await this.getCourierLocation(row.courierId ?? null);
        return this.toView(row, courierLocation);
    }

    private async getCourierLocation(
        courierProfileId: string | null,
    ): Promise<{ latitude: number; longitude: number } | null> {
        if (!courierProfileId) {
            return null;
        }

        const result = await this.prisma.$queryRaw<Array<{ latitude: number | null; longitude: number | null }>>`
            SELECT
                ST_Y(current_location::geometry) AS latitude,
                ST_X(current_location::geometry) AS longitude
            FROM courier_profiles
            WHERE id = ${courierProfileId}
            LIMIT 1
        `;

        const location = result[0];
        if (!location || location.latitude === null || location.longitude === null) {
            return null;
        }

        return {
            latitude: Number(location.latitude),
            longitude: Number(location.longitude),
        };
    }

    private toView(row: any, courierLocation: { latitude: number; longitude: number } | null): OrderDeliveryView {
        return {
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
