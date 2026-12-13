CREATE UNIQUE INDEX "uq_courier_one_active_delivery" ON "orders" ("courier_id")
WHERE "courier_id" IS NOT NULL AND "status" IN ('ASSIGNED_TO_COURIER', 'PICKED_UP', 'DELIVERING', 'PROBLEM');
CREATE UNIQUE INDEX "uq_payment_one_pending_attempt" ON "payment_attempts" ("payment_id") WHERE "status" = 'PENDING';
