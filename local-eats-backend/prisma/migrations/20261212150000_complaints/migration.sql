-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('REGISTERED', 'IN_REVIEW', 'WAITING_RESTAURANT', 'RESOLVED', 'REJECTED');

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "restaurant_decision_deadline_at" SET DEFAULT (CURRENT_TIMESTAMP + interval '10 minutes');

-- CreateTable
CREATE TABLE "complaints" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "requester_user_id" TEXT NOT NULL,
    "registration_key" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'REGISTERED',
    "version" INTEGER NOT NULL DEFAULT 0,
    "restaurant_response" TEXT,
    "resolution_reason" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint_history" (
    "id" TEXT NOT NULL,
    "complaint_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ComplaintStatus" NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint_commands" (
    "complaint_id" TEXT NOT NULL,
    "command_key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "result" JSONB NOT NULL,

    CONSTRAINT "complaint_commands_pkey" PRIMARY KEY ("complaint_id","command_key")
);

-- CreateIndex
CREATE INDEX "complaints_restaurant_id_status_idx" ON "complaints"("restaurant_id", "status");

-- CreateIndex
CREATE INDEX "complaints_requester_user_id_idx" ON "complaints"("requester_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_requester_user_id_registration_key_key" ON "complaints"("requester_user_id", "registration_key");

-- CreateIndex
CREATE UNIQUE INDEX "complaint_history_complaint_id_version_key" ON "complaint_history"("complaint_id", "version");
