-- CreateEnum
CREATE TYPE "FailureReason" AS ENUM ('EXPIRED', 'CUSTOMER_CANCELLED', 'WORKER_CANCELLED', 'WORKER_TIMEOUT', 'WORKER_LATE_GHOSTED', 'ITEM_UNAVAILABLE', 'WRONG_OR_DAMAGED_ITEM', 'CUSTOMER_NO_SHOW', 'CUSTOMER_REFUSED_PAY', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EscrowStatus" ADD VALUE 'PARTIALLY_REFUNDED';
ALTER TYPE "EscrowStatus" ADD VALUE 'FROZEN';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TaskStatus" ADD VALUE 'PURCHASING';
ALTER TYPE "TaskStatus" ADD VALUE 'IN_TRANSIT';
ALTER TYPE "TaskStatus" ADD VALUE 'ARRIVED';
ALTER TYPE "TaskStatus" ADD VALUE 'NO_SHOW';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refundedCentavos" INTEGER,
ADD COLUMN     "releasedCentavos" INTEGER;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledByRole" "Role",
ADD COLUMN     "deliveryProofUrl" TEXT,
ADD COLUMN     "expectedArrivalAt" TIMESTAMP(3),
ADD COLUMN     "failureNote" TEXT,
ADD COLUMN     "failureProofUrl" TEXT,
ADD COLUMN     "failureReason" "FailureReason",
ADD COLUMN     "handoffPin" TEXT,
ADD COLUMN     "pickupAddressId" TEXT,
ADD COLUMN     "purchasedAt" TIMESTAMP(3),
ADD COLUMN     "receiptUrl" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "abonoLimitCentavos" INTEGER NOT NULL DEFAULT 150000,
ADD COLUMN     "codBlocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "outstandingDebtCentavos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "strikeCount" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "tasks_pickupAddressId_idx" ON "tasks"("pickupAddressId");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_pickupAddressId_fkey" FOREIGN KEY ("pickupAddressId") REFERENCES "addresses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
