import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";
import type { CurrentSessionReader } from "../../application/ports/current-session-reader.port";
import type { AuthUser } from "../../presentation/types/auth-user.type";
import { AccountMapper } from "../persistence/account.mapper";
@Injectable()
export class PrismaCurrentSessionReader implements CurrentSessionReader {
  constructor(private readonly prisma: PrismaService) {}
  async authenticate(
    userId: string,
    sessionId: string,
    now: Date,
  ): Promise<AuthUser | null> {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: now } },
      include: { user: true },
    });
    if (!session || !AccountMapper.toDomain(session.user).canLogin())
      return null;
    return { userId: session.user.id, role: session.user.role };
  }
}
