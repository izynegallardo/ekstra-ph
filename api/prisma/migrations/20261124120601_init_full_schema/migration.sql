-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "latitude" DROP NOT NULL,
ALTER COLUMN "longitude" DROP NOT NULL;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "itemReceiptCentavos" INTEGER;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "itemBudgetCentavos" INTEGER,
ADD COLUMN     "pabiliFundingMethod" TEXT,
ADD COLUMN     "paymentMethod" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "payoutPhone" TEXT,
ADD COLUMN     "qrCodeUrl" TEXT;
