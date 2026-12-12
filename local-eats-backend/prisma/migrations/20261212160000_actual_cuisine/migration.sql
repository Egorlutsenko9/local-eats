-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "restaurant_decision_deadline_at" SET DEFAULT (CURRENT_TIMESTAMP + interval '10 minutes');

-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN     "cuisine" TEXT NOT NULL DEFAULT 'Інша кухня';
