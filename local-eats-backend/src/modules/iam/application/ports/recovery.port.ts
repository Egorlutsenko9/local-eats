export const RECOVERY = Symbol("RECOVERY");
export interface Recovery {
  issue(userId: string, destination: string): Promise<void>;
  consume(token: string, passwordHash: string, now: Date): Promise<void>;
}
