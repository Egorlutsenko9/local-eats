import { Injectable } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import type { UnitOfWork } from "../../application/unit-of-work.port";
@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  constructor(private readonly prisma: PrismaService) {}
  run<T>(work: () => Promise<T>): Promise<T> {
    return this.prisma.$transaction(() => work());
  }
}
