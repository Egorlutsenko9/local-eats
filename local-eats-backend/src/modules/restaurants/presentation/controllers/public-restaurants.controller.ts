import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../../../shared/infrastructure/database/prisma.service';
import {
    DEFAULT_DELIVERY_FEE,
    getRestaurantServiceFee,
    getRestaurantWorkingHoursFallback,
} from '../../../../shared/domain/pricing/restaurant-pricing';

type PublicRestaurantView = {
    id: string;
    name: string;
    cuisine: string;
    ratingAvg: number;
    priceTier: '$' | '$$' | '$$$';
    deliveryTime: string;
    coverUrl: string | null;
    tags: string[];
    deliveryFee: number;
    serviceFee: number;
    workingHours: string;
};

type WorkingHourRow = {
    opensAt: string | null;
    closesAt: string | null;
    isClosed: boolean;
};

function buildWorkingHoursLabel(restaurantId: string, hours: WorkingHourRow[]): string {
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

@ApiTags('Public Restaurants')
@Controller('public/restaurants')
export class PublicRestaurantsController {
    constructor(private readonly prisma: PrismaService) {}

    @Get()
    @ApiOperation({ summary: 'List public restaurants for customer catalog' })
    @ApiOkResponse({ description: 'Public restaurants list' })
    async list(): Promise<PublicRestaurantView[]> {
        const rows = await this.prisma.restaurant.findMany({
            where: {
                status: 'ACTIVE',
                verificationStatus: 'VERIFIED',
            },
            orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'desc' }],
            select: {
                id: true,
                name: true,
                coverUrl: true,
                ratingAvg: true,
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
            cuisine: row.city ? `Ресторан · ${row.city}` : 'Ресторан',
            ratingAvg: row.ratingAvg ?? 0,
            priceTier: '$$',
            deliveryTime: '20-40 хв',
            coverUrl: row.coverUrl,
            tags: [],
            deliveryFee: DEFAULT_DELIVERY_FEE,
            serviceFee: getRestaurantServiceFee(row.id),
            workingHours: buildWorkingHoursLabel(row.id, row.workingHours),
        }));
    }
}
