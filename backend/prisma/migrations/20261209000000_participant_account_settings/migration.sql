-- Unified Participant Account & Settings
-- Adds account verification, regional preferences, granular notification
-- preferences, tracked sessions, password history, TOTP recovery codes and a
-- privacy request workflow. Financial/transaction tables are intentionally not
-- touched: no request in this module can delete payments, orders or refunds.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "phone_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "bio" TEXT,
  ADD COLUMN IF NOT EXISTS "two_factor_secret" TEXT,
  ADD COLUMN IF NOT EXISTS "two_factor_enabled_at" TIMESTAMP(3);

ALTER TABLE "user_preferences"
  ADD COLUMN IF NOT EXISTS "time_format" TEXT NOT NULL DEFAULT '12h',
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "sidebar_collapsed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "registration_confirmation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "event_updates" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "event_cancellation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "event_reminders" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "upcoming_event_reminders" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "ticket_confirmation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "ticket_updates" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "ticket_cancellation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "payment_successful" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "payment_failed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "refund_updates" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "login_alerts" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "important_announcements" BOOLEAN NOT NULL DEFAULT false;

-- Supported values are constrained in the database as well as in the API.
-- Normalise legacy rows first so applying this migration never fails on data
-- written by older builds.
UPDATE "user_preferences" SET "language" = 'en' WHERE "language" NOT IN ('en', 'hi', 'mr');
UPDATE "user_preferences" SET "date_format" = 'DD/MM/YYYY' WHERE "date_format" NOT IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD');
UPDATE "user_preferences" SET "theme" = 'light' WHERE "theme" NOT IN ('light', 'dark', 'system');
ALTER TABLE "user_preferences" DROP CONSTRAINT IF EXISTS "user_preferences_theme_check";
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_theme_check"
  CHECK ("theme" IN ('light', 'dark', 'system'));
ALTER TABLE "user_preferences" DROP CONSTRAINT IF EXISTS "user_preferences_language_check";
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_language_check"
  CHECK ("language" IN ('en', 'hi', 'mr'));
ALTER TABLE "user_preferences" DROP CONSTRAINT IF EXISTS "user_preferences_date_format_check";
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_date_format_check"
  CHECK ("date_format" IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'));
ALTER TABLE "user_preferences" DROP CONSTRAINT IF EXISTS "user_preferences_time_format_check";
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_time_format_check"
  CHECK ("time_format" IN ('12h', '24h'));
ALTER TABLE "user_preferences" DROP CONSTRAINT IF EXISTS "user_preferences_currency_check";
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_currency_check"
  CHECK ("currency" IN ('INR', 'USD', 'EUR'));

-- Active sign-in sessions. Only a SHA-256 digest of the signed token is stored;
-- raw JWTs are never persisted or returned by any API.
CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "user_agent" TEXT,
  "ip_address" VARCHAR(64),
  "device_label" VARCHAR(120),
  "browser" VARCHAR(80),
  "os" VARCHAR(80),
  "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_token_hash_key" ON "user_sessions"("token_hash");
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_last_active_at_idx" ON "user_sessions"("user_id", "last_active_at" DESC);
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_revoked_at_idx" ON "user_sessions"("user_id", "revoked_at");
ALTER TABLE "user_sessions" DROP CONSTRAINT IF EXISTS "user_sessions_user_id_fkey";
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Password history prevents immediate reuse without storing plaintext.
CREATE TABLE IF NOT EXISTS "password_history" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "password_hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_history_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "password_history_user_id_created_at_idx" ON "password_history"("user_id", "created_at" DESC);
ALTER TABLE "password_history" DROP CONSTRAINT IF EXISTS "password_history_user_id_fkey";
ALTER TABLE "password_history" ADD CONSTRAINT "password_history_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One-time recovery codes are stored hashed and are single use.
CREATE TABLE IF NOT EXISTS "two_factor_recovery_codes" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "code_hash" TEXT NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "two_factor_recovery_codes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "two_factor_recovery_codes_user_id_idx" ON "two_factor_recovery_codes"("user_id");
ALTER TABLE "two_factor_recovery_codes" DROP CONSTRAINT IF EXISTS "two_factor_recovery_codes_user_id_fkey";
ALTER TABLE "two_factor_recovery_codes" ADD CONSTRAINT "two_factor_recovery_codes_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Privacy requests are audit records. They never trigger immediate deletion of
-- legally retained financial records.
CREATE TABLE IF NOT EXISTS "privacy_requests" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reason" TEXT,
  "metadata" JSONB,
  "reviewed_at" TIMESTAMP(3),
  "review_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "privacy_requests_user_id_created_at_idx" ON "privacy_requests"("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "privacy_requests_status_created_at_idx" ON "privacy_requests"("status", "created_at");
ALTER TABLE "privacy_requests" DROP CONSTRAINT IF EXISTS "privacy_requests_type_check";
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_type_check"
  CHECK ("type" IN ('DATA_EXPORT', 'DEACTIVATION', 'DELETION'));
ALTER TABLE "privacy_requests" DROP CONSTRAINT IF EXISTS "privacy_requests_status_check";
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_status_check"
  CHECK ("status" IN ('PENDING', 'IN_REVIEW', 'COMPLETED', 'REJECTED'));
ALTER TABLE "privacy_requests" DROP CONSTRAINT IF EXISTS "privacy_requests_user_id_fkey";
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
