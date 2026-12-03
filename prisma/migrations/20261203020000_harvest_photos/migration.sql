-- CreateTable
CREATE TABLE "HarvestPhoto" (
    "id" TEXT NOT NULL,
    "harvestId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HarvestPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HarvestPhoto_harvestId_idx" ON "HarvestPhoto"("harvestId");

-- AddForeignKey
ALTER TABLE "HarvestPhoto" ADD CONSTRAINT "HarvestPhoto_harvestId_fkey" FOREIGN KEY ("harvestId") REFERENCES "Harvest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

