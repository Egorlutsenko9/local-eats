import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from "../../services/password-hasher.port";
import { RECOVERY, type Recovery } from "../../ports/recovery.port";
import { PasswordHash } from "../../../domain/value-objects/password-hash.vo";
import { ResetPasswordCommand } from "./reset-password.command";

@Injectable()
export class ResetPasswordUseCase {
  constructor(
    @Inject(RECOVERY) private readonly recovery: Recovery,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
  ) {}
  async execute(command: ResetPasswordCommand): Promise<void> {
    if (!command.token || !/^[a-f0-9]{64}$/.test(command.token))
      throw new UnauthorizedException("Invalid recovery token");
    const hash = PasswordHash.create(
      await this.passwordHasher.hash(command.newPassword),
    );
    await this.recovery.consume(command.token, hash.value, new Date());
  }
}
