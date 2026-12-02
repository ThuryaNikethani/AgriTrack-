-- AlterTable
ALTER TABLE "Crop" ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "Batch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Batch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Batch_startDate_idx" ON "Batch"("startDate");

-- CreateIndex
CREATE INDEX "Crop_batchId_idx" ON "Crop"("batchId");

-- AddForeignKey
ALTER TABLE "Crop" ADD CONSTRAINT "Crop_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Put crops that already exist into "Batch 1" (only when there are crops).
INSERT INTO "Batch" ("id", "name", "startDate", "endDate", "notes", "updatedAt")
SELECT gen_random_uuid()::text,
       'Batch 1 - ' || to_char((MIN("plantedDate") AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Colombo', 'Mon YYYY'),
       MIN("plantedDate"),
       MAX(COALESCE("seasonEndDate", "expectedHarvestDate")),
       'Crops planted before batches were added.',
       CURRENT_TIMESTAMP
FROM "Crop"
HAVING COUNT(*) > 0;

UPDATE "Crop" SET "batchId" = (SELECT "id" FROM "Batch" ORDER BY "createdAt" LIMIT 1)
WHERE "batchId" IS NULL;
