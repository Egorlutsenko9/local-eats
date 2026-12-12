import { CLOCK, SystemClock } from "../../application/clock.port";
import { UNIT_OF_WORK } from "../../application/unit-of-work.port";
import { PrismaUnitOfWork } from "./prisma-unit-of-work";
import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    PrismaService,
    { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },
  ],
  exports: [CLOCK, PrismaService, UNIT_OF_WORK],
})
export class DatabaseModule {}
