import { ConflictException } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";
import type { DeliveryProblemReport } from "../../domain/entities/delivery-problem-report.entity";
import type { DeliveryProblemReportRepository } from "../../application/ports/delivery-problem-report.repository.port";
import { DeliveryProblemReportPrismaMapper } from "./mappers/delivery-problem-report-prisma.mapper";

@Injectable()
export class PrismaDeliveryProblemReportRepository implements DeliveryProblemReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async lockOrder(orderId: string): Promise<void> {
    await this.prisma
      .$queryRaw`SELECT id FROM orders WHERE id=${orderId} FOR UPDATE`;
  }
  async countOpenByOrderId(orderId: string): Promise<number> {
    return this.prisma.deliveryProblemReport.count({
      where: { orderId, status: "OPEN" },
    });
  }
  async findById(id: UUID): Promise<DeliveryProblemReport | null> {
    const row = await this.prisma.deliveryProblemReport.findUnique({
      where: { id: id.value },
    });
    return row ? DeliveryProblemReportPrismaMapper.toDomain(row) : null;
  }

  async save(report: DeliveryProblemReport): Promise<void> {
    const data = DeliveryProblemReportPrismaMapper.toPersistence(report);
    const prior = await this.prisma.deliveryProblemReport.findUnique({
      where: { id: data.id },
    });
    if (prior?.status === "RESOLVED" && data.status !== "RESOLVED")
      throw new ConflictException("Problem already resolved");
    await this.prisma.deliveryProblemReport.upsert({
      where: { id: data.id },
      create: data,
      update: {
        status: data.status,
        resolvedAt: data.resolvedAt,
        updatedAt: data.updatedAt,
      },
    });
  }
}
