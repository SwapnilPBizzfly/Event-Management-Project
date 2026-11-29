-- Eventora has exactly two application roles: ORGANIZER and PARTICIPANT.
-- PostgreSQL cannot drop an enum value, so rebuild the type after moving any
-- legacy super-admin accounts into the organizer role.
UPDATE "users" SET "role" = 'ADMIN' WHERE "role" = 'SUPER_ADMIN';

ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TYPE "Role" RENAME TO "RoleLegacy";
CREATE TYPE "Role" AS ENUM ('ORGANIZER', 'PARTICIPANT');
ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "Role"
  USING (CASE "role"::text WHEN 'ADMIN' THEN 'ORGANIZER' ELSE "role"::text END)::"Role";
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'PARTICIPANT';
DROP TYPE "RoleLegacy";

-- Organizers are active immediately; the approval console no longer exists.
UPDATE "users"
SET "is_active" = true,
    "organizer_status" = 'APPROVED',
    "organizer_approved_at" = COALESCE("organizer_approved_at", NOW())
WHERE "role" = 'ORGANIZER'
  AND ("is_active" = false OR "organizer_status" = 'PENDING');

-- Events are published by their organizer, with no platform moderation step.
UPDATE "events" SET "status" = 'PUBLISHED' WHERE "status" IN ('PENDING', 'APPROVED', 'REJECTED');
