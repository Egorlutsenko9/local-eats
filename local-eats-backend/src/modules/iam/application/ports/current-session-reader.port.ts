export type CurrentSessionUser = { userId: string; role: string };
export const CURRENT_SESSION_READER = Symbol("CURRENT_SESSION_READER");
export interface CurrentSessionReader {
  authenticate(
    userId: string,
    sessionId: string,
    now: Date,
  ): Promise<CurrentSessionUser | null>;
}
