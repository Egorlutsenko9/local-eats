import { UnauthorizedException } from "@nestjs/common";
import { Injectable } from "@nestjs/common";

import type {
  CreateSessionProps,
  SessionRepository,
  UserSessionRecord,
} from "../../domain/repositories/session.repository";
import { PrismaService } from "../../../../shared/infrastructure/database/prisma.service";

@Injectable()
export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveById(
    id: string,
    userId: string,
    now: Date,
  ): Promise<UserSessionRecord | null> {
    return this.prisma.userSession.findFirst({
      where: { id, userId, revokedAt: null, expiresAt: { gt: now } },
    });
  }

  async create(props: CreateSessionProps): Promise<void> {
    await this.prisma.userSession.create({
      data: {
        id: props.id,
        userId: props.userId,
        refreshTokenHash: props.refreshTokenHash,
        userAgent: props.userAgent ?? null,
        ipAddress: props.ipAddress ?? null,
        deviceName: props.deviceName ?? null,
        expiresAt: props.expiresAt,
      },
    });
  }

  async findActiveByRefreshTokenHash(
    refreshTokenHash: string,
    now: Date,
  ): Promise<UserSessionRecord | null> {
    const session = await this.prisma.userSession.findFirst({
      where: {
        refreshTokenHash,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },
    });

    return session
      ? {
          id: session.id,
          userId: session.userId,
          refreshTokenHash: session.refreshTokenHash,
          expiresAt: session.expiresAt,
          revokedAt: session.revokedAt,
        }
      : null;
  }

  async rotateRefreshTokenHash(
    currentRefreshTokenHash: string,
    newRefreshTokenHash: string,
    expiresAt: Date,
    rotatedAt: Date,
  ): Promise<void> {
    const result = await this.prisma.userSession.updateMany({
      where: {
        expiresAt: { gt: rotatedAt },
        refreshTokenHash: currentRefreshTokenHash,
        revokedAt: null,
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        expiresAt,
        lastUsedAt: rotatedAt,
      },
    });
    if (result.count !== 1)
      throw new UnauthorizedException(
        "Refresh token already rotated or revoked",
      );
  }

  async revokeByRefreshTokenHash(
    refreshTokenHash: string,
    revokedAt: Date,
  ): Promise<void> {
    const session = await this.prisma.userSession.findFirst({
      where: {
        refreshTokenHash,
        revokedAt: null,
        expiresAt: {
          gt: revokedAt,
        },
      },
    });

    if (!session) {
      return;
    }

    await this.prisma.userSession.update({
      where: {
        id: session.id,
      },
      data: {
        revokedAt,
      },
    });
  }

  async revokeAllByUserId(userId: string, revokedAt: Date): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: {
          gt: revokedAt,
        },
      },
      data: {
        revokedAt,
      },
    });
  }
}
