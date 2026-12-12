import { Inject, Injectable } from "@nestjs/common";
import {
  CATALOG_REVISION,
  type CatalogRevision,
} from "../../../catalog/application/ports/catalog-revision.port";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type {
  CatalogOrderReader,
  OrderableItemReadModel,
} from "../../application/ports/catalog-order-reader.port";

@Injectable()
export class PrismaCatalogOrderReader implements CatalogOrderReader {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CATALOG_REVISION) private readonly revisions: CatalogRevision,
  ) {}

  lockCatalogVersion(restaurantId: string): Promise<number> {
    return this.revisions.lockVersion(restaurantId);
  }

  async getItemsByIds(ids: string[]): Promise<OrderableItemReadModel[]> {
    if (ids.length === 0) {
      return [];
    }

    const rows = await this.prisma.menuItem.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        restaurantId: true,
        name: true,
        price: true,
        status: true,
        category: { select: { isActive: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      restaurantId: row.restaurantId,
      name: row.name,
      price: Number(row.price),
      status: row.category?.isActive === false ? "UNAVAILABLE" : row.status,
    }));
  }
}
