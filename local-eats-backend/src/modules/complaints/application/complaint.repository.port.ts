import type { ComplaintSnapshot } from "../domain/complaint";
export const COMPLAINT_REPOSITORY = Symbol("COMPLAINT_REPOSITORY");
export type ComplaintCommandResult = {
  fingerprint: string;
  result: ComplaintSnapshot;
};
export interface ComplaintRepository {
  find(id: string): Promise<ComplaintSnapshot | null>;
  list(userId: string, isAdmin: boolean): Promise<ComplaintSnapshot[]>;
  findRegistration(
    userId: string,
    key: string,
  ): Promise<ComplaintSnapshot | null>;
  create(complaint: ComplaintSnapshot): Promise<void>;
  findCommand(id: string, key: string): Promise<ComplaintCommandResult | null>;
  save(
    complaint: ComplaintSnapshot,
    expectedVersion: number,
    actorUserId: string,
    reason: string,
    key: string,
    fingerprint: string,
  ): Promise<void>;
}
