export type ResetPasswordCommandProps = {
  token: string;
  newPassword: string;
};

export class ResetPasswordCommand {
  public readonly token: string;
  public readonly newPassword: string;

  private constructor(props: ResetPasswordCommandProps) {
    this.token = props.token;
    this.newPassword = props.newPassword;
  }

  static create(props: ResetPasswordCommandProps): ResetPasswordCommand {
    return new ResetPasswordCommand({
      token: props.token?.trim(),
      newPassword: props.newPassword,
    });
  }
}
