-- Per-channel notification preferences for the unified account page.
-- Mandatory transactional and security channels are defaulted on and are
-- enforced by the API; the database defaults keep direct inserts safe too.

ALTER TABLE "user_preferences"
  ADD COLUMN IF NOT EXISTS "events_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "events_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "tickets_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "tickets_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "payments_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "payments_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "account_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "account_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "reminders_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "reminders_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "promotions_email" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "promotions_in_app" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "transactional_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "transactional_in_app" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "security_email" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "security_in_app" BOOLEAN NOT NULL DEFAULT true;
