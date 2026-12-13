-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "checkout_fingerprint" TEXT,
ADD COLUMN     "checkout_key" TEXT,
ADD COLUMN     "recipient_name" TEXT,
ADD COLUMN     "recipient_phone" TEXT,
ADD COLUMN     "restaurant_decision_deadline_at" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP + interval '10 minutes');

-- CreateIndex
CREATE INDEX "orders_restaurant_decision_deadline_at_status_idx" ON "orders"("restaurant_decision_deadline_at", "status");

-- CreateIndex
CREATE UNIQUE INDEX "orders_customer_id_checkout_key_key" ON "orders"("customer_id", "checkout_key");
