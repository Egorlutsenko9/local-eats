import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join, resolve } from "path";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { Recovery } from "../../application/ports/recovery.port";

@Injectable()
export class PrismaRecovery implements Recovery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async issue(userId: string, destination: string): Promise<void> {
    // Explicit development transport. A deployed provider must replace this adapter.
    if (
      this.config.get("RECOVERY_TRANSPORT") !== "file" ||
      this.config.get("NODE_ENV") === "production"
    ) {
      throw new ServiceUnavailableException(
        "Recovery transport is not configured",
      );
    }
    const token = randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(token).digest("hex");
    const directory = resolve(
      this.config.get<string>("RECOVERY_DIRECTORY") ?? ".dev-messages",
    );
    await mkdir(directory, { recursive: true });
    await this.prisma.recoveryToken.create({
      data: {
        tokenHash: hash,
        userId,
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    await writeFile(
      join(directory, `${hash}.json`),
      JSON.stringify({ destination, token, expiresInMinutes: 15 }),
      { mode: 0o600 },
    );
  }

  async consume(token: string, passwordHash: string, now: Date): Promise<void> {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.recoveryToken.findUnique({ where: { tokenHash } });
      if (!row || row.consumedAt || row.expiresAt <= now)
        throw new UnauthorizedException("Invalid recovery token");
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${row.userId} FOR UPDATE`;
      const account = await tx.user.findUnique({ where: { id: row.userId } });
      if (
        !account ||
        account.status === "DELETED" ||
        (account.status === "BLOCKED" &&
          (!account.blockedUntil || account.blockedUntil > now))
      ) {
        throw new UnauthorizedException("Invalid recovery token");
      }
      const consumed = await tx.recoveryToken.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1)
        throw new UnauthorizedException("Invalid recovery token");
      await tx.user.update({
        where: { id: row.userId },
        data: { passwordHash },
      });
      await tx.userSession.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.recoveryToken.updateMany({
        where: { userId: row.userId, consumedAt: null },
        data: { consumedAt: now },
      });
    });
  }
}
