/** Called inside the owning UnitOfWork. The lock lasts until commit/rollback. */
export interface CatalogRevision {
  lockVersion(restaurantId: string): Promise<number>;
  advance(restaurantId: string): Promise<number>;
}
export const CATALOG_REVISION = Symbol("CATALOG_REVISION");
