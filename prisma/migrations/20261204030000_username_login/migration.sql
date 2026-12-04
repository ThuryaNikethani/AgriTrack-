-- Users sign in with a username; email becomes optional.
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- Existing users get the part of their email before the @ (letters, digits, . _ - only).
UPDATE "User" SET "username" = lower(regexp_replace(split_part("email", '@', 1), '[^a-zA-Z0-9._-]', '', 'g'));

-- Empty or repeated usernames get the end of the user id added.
UPDATE "User" u
SET "username" = u."username" || '-' || right(u."id", 4)
WHERE length(u."username") < 3
   OR EXISTS (SELECT 1 FROM "User" o WHERE o."username" = u."username" AND o."id" < u."id");

ALTER TABLE "User" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
