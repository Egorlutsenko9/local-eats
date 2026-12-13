import { ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../../shared/infrastructure/database/prisma.service";
import type { ComplaintSnapshot } from "../domain/complaint";
import type {
  ComplaintRepository,
  ComplaintCommandResult,
} from "../application/complaint.repository.port";
@Injectable()
export class PrismaComplaintRepository implements ComplaintRepository {
  constructor(private readonly prisma: PrismaService) {}
  find(id: string): Promise<ComplaintSnapshot | null> {
    return this.prisma.complaint.findUnique({ where: { id } });
  }
  async list(userId: string, isAdmin: boolean): Promise<ComplaintSnapshot[]> {
    const staff = await this.prisma.restaurantStaff.findMany({
      where: { userId },
      select: { restaurantId: true },
    });
    return this.prisma.complaint.findMany({
      where: isAdmin
        ? {}
        : {
            OR: [
              { requesterUserId: userId },
              { restaurantId: { in: staff.map((s) => s.restaurantId) } },
            ],
          },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }
  async findRegistration(
    userId: string,
    key: string,
  ): Promise<ComplaintSnapshot | null> {
    await this.prisma
      .$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    return this.prisma.complaint.findUnique({
      where: {
        requesterUserId_registrationKey: {
          requesterUserId: userId,
          registrationKey: key,
        },
      },
    });
  }
  async create(complaint: ComplaintSnapshot): Promise<void> {
    await this.prisma.complaint.create({ data: complaint });
    await this.prisma.complaintHistory.create({
      data: {
        complaintId: complaint.id,
        version: 0,
        status: complaint.status,
        actorUserId: complaint.requesterUserId,
        reason: complaint.description,
      },
    });
  }
  async findCommand(
    id: string,
    key: string,
  ): Promise<ComplaintCommandResult | null> {
    await this.prisma
      .$queryRaw`SELECT id FROM complaints WHERE id = ${id} FOR UPDATE`;
    const row = await this.prisma.complaintCommand.findUnique({
      where: { complaintId_commandKey: { complaintId: id, commandKey: key } },
    });
    if (!row) return null;
    const raw = row.result as unknown as ComplaintSnapshot;
    return {
      fingerprint: row.fingerprint,
      result: {
        ...raw,
        createdAt: new Date(raw.createdAt),
        updatedAt: new Date(raw.updatedAt),
        resolvedAt: raw.resolvedAt ? new Date(raw.resolvedAt) : null,
      },
    };
  }
  async save(
    complaint: ComplaintSnapshot,
    expectedVersion: number,
    actorUserId: string,
    reason: string,
    key: string,
    fingerprint: string,
  ): Promise<void> {
    const result = await this.prisma.complaint.updateMany({
      where: { id: complaint.id, version: expectedVersion },
      data: {
        status: complaint.status,
        version: complaint.version,
        restaurantResponse: complaint.restaurantResponse,
        resolutionReason: complaint.resolutionReason,
        resolvedAt: complaint.resolvedAt,
        updatedAt: complaint.updatedAt,
      },
    });
    if (result.count !== 1)
      throw new ConflictException("Complaint changed; reload before retrying");
    await this.prisma.complaintHistory.create({
      data: {
        complaintId: complaint.id,
        version: complaint.version,
        status: complaint.status,
        actorUserId,
        reason,
      },
    });
    await this.prisma.complaintCommand.create({
      data: {
        complaintId: complaint.id,
        commandKey: key,
        fingerprint,
        result: JSON.parse(JSON.stringify(complaint)) as Prisma.InputJsonValue,
      },
    });
  }
}
