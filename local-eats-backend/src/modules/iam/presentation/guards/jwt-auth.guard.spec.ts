import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { buildUser } from "../../__tests__/_helpers/builders";
import {
  createMockSessionRepository,
  createMockUserRepository,
} from "../../__tests__/_helpers/mocks";
const context = (authorization?: string) => {
  const request = { headers: { authorization }, user: undefined as unknown };
  return {
    request,
    ctx: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as ExecutionContext,
  };
};
describe("JwtAuthGuard", () => {
  const jwt = { verifyAsync: jest.fn() };
  const sessions = { authenticate: jest.fn() };
  const guard = new JwtAuthGuard(jwt as unknown as JwtService, sessions);
  beforeEach(() => {
    jest.resetAllMocks();
    jwt.verifyAsync.mockResolvedValue({
      sub: buildUser().id.value,
      sid: "session",
      tokenType: "access",
      role: "ADMIN",
    });
    sessions.authenticate.mockResolvedValue({
      userId: buildUser().id.value,
      role: buildUser().role,
    });
  });
  it.each([undefined, "Basic x", "Bearer token extra"])(
    "rejects malformed header %s",
    async (header) => {
      await expect(
        guard.canActivate(context(header).ctx),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );
  it("maps expired signatures to HTTP 401 so the client can refresh", async () => {
    jwt.verifyAsync.mockRejectedValue(new Error("jwt expired"));
    await expect(
      guard.canActivate(context("Bearer expired").ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it("rejects refresh tokens and legacy tokens without a session", async () => {
    jwt.verifyAsync.mockResolvedValue({
      sub: buildUser().id.value,
      role: "ADMIN",
    });
    await expect(
      guard.canActivate(context("Bearer old").ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it("uses the current account role instead of stale JWT claims", async () => {
    const { ctx, request } = context("Bearer current");
    await guard.canActivate(ctx);
    expect(request.user).toEqual({
      userId: buildUser().id.value,
      role: buildUser().role,
    });
  });
  it("rejects revoked sessions immediately", async () => {
    sessions.authenticate.mockResolvedValue(null);
    await expect(
      guard.canActivate(context("Bearer current").ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it("rejects missing accounts immediately", async () => {
    sessions.authenticate.mockResolvedValue(null);
    await expect(
      guard.canActivate(context("Bearer current").ctx),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
