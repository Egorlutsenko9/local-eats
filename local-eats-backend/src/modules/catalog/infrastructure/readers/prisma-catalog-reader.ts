import { Inject, Injectable } from "@nestjs/common";
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from "../../../../shared/application/unit-of-work.port";
import {
  CATALOG_REVISION,
  type CatalogRevision,
} from "../../application/ports/catalog-revision.port";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type {
  CatalogReader,
  CatalogReadModel,
  MenuItemReadModel,
} from "../../application/ports/catalog-reader.port";
import type { MenuItemStatus } from "../../domain/enums/menu-item-status.enum";

@Injectable()
export class PrismaCatalogReader implements CatalogReader {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(CATALOG_REVISION) private readonly revisions: CatalogRevision,
  ) {}

  async getManagerCatalog(restaurantId: string): Promise<CatalogReadModel> {
    return this.unitOfWork.run(async () => {
      const catalogVersion = await this.revisions.lockVersion(restaurantId);
      const [categories, uncategorizedItems] = await this.prisma.$transaction([
        this.prisma.menuCategory.findMany({
          where: { restaurantId },
          orderBy: { position: "asc" },
          include: {
            items: {
              orderBy: { createdAt: "asc" },
            },
          },
        }),
        this.prisma.menuItem.findMany({
          where: { restaurantId, categoryId: null },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return {
        restaurantId,
        catalogVersion,
        categories: categories.map((cat) => ({
          id: cat.id,
          restaurantId: cat.restaurantId,
          name: cat.name,
          position: cat.position,
          isActive: cat.isActive,
          items: cat.items.map(this.toItemReadModel),
          createdAt: cat.createdAt,
          updatedAt: cat.updatedAt,
        })),
        uncategorizedItems: uncategorizedItems.map(this.toItemReadModel),
      };
    });
  }

  async getPublicCatalog(restaurantId: string): Promise<CatalogReadModel> {
    return this.unitOfWork.run(async () => {
      const catalogVersion = await this.revisions.lockVersion(restaurantId);
      const [categories, uncategorizedItems] = await this.prisma.$transaction([
        this.prisma.menuCategory.findMany({
          where: { restaurantId, isActive: true },
          orderBy: { position: "asc" },
          include: {
            items: {
              where: { status: { not: "HIDDEN" } },
              orderBy: { createdAt: "asc" },
            },
          },
        }),
        this.prisma.menuItem.findMany({
          where: {
            restaurantId,
            categoryId: null,
            status: { not: "HIDDEN" },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return {
        restaurantId,
        catalogVersion,
        categories: categories.map((cat) => ({
          id: cat.id,
          restaurantId: cat.restaurantId,
          name: cat.name,
          position: cat.position,
          isActive: cat.isActive,
          items: cat.items.map(this.toItemReadModel),
          createdAt: cat.createdAt,
          updatedAt: cat.updatedAt,
        })),
        uncategorizedItems: uncategorizedItems.map(this.toItemReadModel),
      };
    });
  }

  private toItemReadModel(item: any): MenuItemReadModel {
    return {
      id: item.id,
      restaurantId: item.restaurantId,
      categoryId: item.categoryId ?? null,
      name: item.name,
      description: item.description ?? null,
      imageUrl: item.imageUrl ?? null,
      price: Number(item.price),
      status: item.status as MenuItemStatus,
      weightGrams: item.weightGrams ?? null,
      estimatedCookTime: item.estimatedCookTime ?? null,
      isPopular: item.isPopular,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
