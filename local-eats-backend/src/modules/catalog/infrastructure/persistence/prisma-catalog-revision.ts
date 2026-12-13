import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { CatalogRevision } from "../../application/ports/catalog-revision.port";

@Injectable()
export class PrismaCatalogRevision implements CatalogRevision {
  constructor(private readonly prisma: PrismaService) {}

  async lockVersion(restaurantId: string): Promise<number> {
    this.prisma.requireTransaction();
    // An advisory transaction lock also covers a new restaurant without a
    // revision row. All supported menu writers and checkout use this boundary.
    await this.prisma
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`catalog:${restaurantId}`}, 0))::text`;
    const revision = await this.prisma.catalogRevision.findUnique({
      where: { restaurantId },
    });
    return revision?.version ?? 0;
  }

  async advance(restaurantId: string): Promise<number> {
    await this.lockVersion(restaurantId);
    const revision = await this.prisma.catalogRevision.upsert({
      where: { restaurantId },
      create: { restaurantId, version: 1 },
      update: { version: { increment: 1 } },
    });
    return revision.version;
  }
}
