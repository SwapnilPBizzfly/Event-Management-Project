-- Organizer profile links and pending encrypted TOTP setup state.
-- Secrets are encrypted by the application before they reach these columns.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "website" TEXT,
  ADD COLUMN IF NOT EXISTS "linkedin_url" TEXT,
  ADD COLUMN IF NOT EXISTS "twitter_url" TEXT,
  ADD COLUMN IF NOT EXISTS "instagram_url" TEXT,
  ADD COLUMN IF NOT EXISTS "facebook_url" TEXT,
  ADD COLUMN IF NOT EXISTS "two_factor_pending_secret" TEXT,
  ADD COLUMN IF NOT EXISTS "two_factor_pending_expires_at" TIMESTAMP(3);
