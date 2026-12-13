import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import type { AuthUser } from "../types/auth-user.type";
import {
  CURRENT_SESSION_READER,
  type CurrentSessionReader,
} from "../../application/ports/current-session-reader.port";
import { UUID } from "../../../../shared/domain/value-objects/uuid.vo";

type JwtPayload = { sub?: string; sid?: string; tokenType?: string };
type AuthenticatedRequest = Request & { user?: AuthUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(CURRENT_SESSION_READER)
    private readonly sessions: CurrentSessionReader,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const match = /^Bearer ([^ ]+)$/.exec(request.headers.authorization ?? "");
    if (!match) throw new UnauthorizedException("Missing access token");
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(match[1]);
    } catch {
      throw new UnauthorizedException("Invalid access token");
    }
    if (!payload.sub || !payload.sid || payload.tokenType !== "access") {
      throw new UnauthorizedException("Invalid access token");
    }
    let id: UUID;
    try {
      id = UUID.create(payload.sub);
    } catch {
      throw new UnauthorizedException("Invalid access token");
    }
    const current = await this.sessions.authenticate(
      id.value,
      payload.sid,
      new Date(),
    );
    if (!current) throw new UnauthorizedException("Invalid access token");
    request.user = current;
    return true;
  }
}
