import { ApiProperty } from "@nestjs/swagger";
import { IsString, Length, MinLength } from "class-validator";

export class ResetPasswordRequestDto {
  @ApiProperty({
    example: "64-character-recovery-token",
    description:
      "One-time recovery token delivered through the configured transport",
  })
  @IsString()
  @Length(64, 64)
  token: string;

  @ApiProperty({
    example: "NewStrongPassword123",
    description: "New account password",
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  newPassword: string;
}
