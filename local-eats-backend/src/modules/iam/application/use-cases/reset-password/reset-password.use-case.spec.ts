import { ResetPasswordUseCase } from "./reset-password.use-case";
import { ResetPasswordCommand } from "./reset-password.command";
import { createMockPasswordHasher } from "../../../__tests__/_helpers/mocks";
import { TEST_BCRYPT_HASH } from "../../../__tests__/_helpers/builders";
describe("ResetPasswordUseCase", () => {
  const recovery = { issue: jest.fn(), consume: jest.fn() };
  const hasher = createMockPasswordHasher();
  const useCase = new ResetPasswordUseCase(recovery, hasher);
  beforeEach(() => {
    jest.resetAllMocks();
    hasher.hash.mockResolvedValue(TEST_BCRYPT_HASH);
  });
  it("passes the one-time token to atomic consumption after hashing the password", async () => {
    await useCase.execute(
      ResetPasswordCommand.create({
        token: "a".repeat(64),
        newPassword: "next-password",
      }),
    );
    expect(recovery.consume).toHaveBeenCalledWith(
      "a".repeat(64),
      TEST_BCRYPT_HASH,
      expect.any(Date),
    );
  });
  it("never resets an account using only its public user ID", async () => {
    await expect(
      useCase.execute({
        userId: "public-id",
        newPassword: "next-password",
      } as never),
    ).rejects.toThrow();
    expect(recovery.consume).not.toHaveBeenCalled();
  });
  it("does not swallow expired or reused token errors", async () => {
    recovery.consume.mockRejectedValue(new Error("Invalid recovery token"));
    await expect(
      useCase.execute(
        ResetPasswordCommand.create({
          token: "a".repeat(64),
          newPassword: "next-password",
        }),
      ),
    ).rejects.toThrow("Invalid recovery token");
  });
});
