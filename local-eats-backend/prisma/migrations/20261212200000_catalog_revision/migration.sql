CREATE TABLE "catalog_revisions" (
  "restaurant_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "catalog_revisions_pkey" PRIMARY KEY ("restaurant_id"),
  CONSTRAINT "catalog_revisions_version_nonnegative" CHECK ("version" >= 0),
  CONSTRAINT "catalog_revisions_restaurant_id_fkey" FOREIGN KEY ("restaurant_id")
    REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "catalog_revisions" ("restaurant_id", "version")
SELECT "id", 0 FROM "restaurants";
ALTER TABLE "orders" ADD COLUMN "catalog_version" INTEGER;
ALTER TABLE "orders" ADD CONSTRAINT "orders_catalog_version_nonnegative"
  CHECK ("catalog_version" IS NULL OR "catalog_version" >= 0);
