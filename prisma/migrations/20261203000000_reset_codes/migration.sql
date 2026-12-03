-- CreateEnum
CREATE TYPE "ResetCodeKind" AS ENUM ('PHONE', 'ADMIN', 'RECOVERY');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "resetFailedAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "resetLockedUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ResetCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ResetCodeKind" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResetCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ResetCode_userId_idx" ON "ResetCode"("userId");

-- AddForeignKey
ALTER TABLE "ResetCode" ADD CONSTRAINT "ResetCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

