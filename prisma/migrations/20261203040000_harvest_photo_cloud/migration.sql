-- AlterTable
ALTER TABLE "HarvestPhoto" ADD COLUMN     "storageKey" TEXT,
ALTER COLUMN "data" DROP NOT NULL;

