export const UNIT_OF_WORK = Symbol("UNIT_OF_WORK");
/** Owns one atomic application operation across all participating repositories. */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}
