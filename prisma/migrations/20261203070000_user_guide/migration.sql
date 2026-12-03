-- AlterTable
ALTER TABLE "User" ADD COLUMN "guideSeenAt" TIMESTAMP(3);

-- Existing users already know the system: the guide opens by itself only for new accounts.
UPDATE "User" SET "guideSeenAt" = CURRENT_TIMESTAMP;
