-- Professional profile and settings for organizers and participants.
-- `ADMIN` is the persisted organizer role; `PARTICIPANT` is unchanged.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "designation" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "location" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "date_of_birth" DATE;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "state" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" TEXT;

CREATE TABLE IF NOT EXISTS "organizations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "logo_url" TEXT,
    "email" TEXT,
    "contact_number" TEXT,
    "website" TEXT,
    "address" TEXT,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organizations_user_id_key" ON "organizations"("user_id");

ALTER TABLE "organizations"
    ADD CONSTRAINT "organizations_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "compact_layout" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "date_format" TEXT NOT NULL DEFAULT 'DD/MM/YYYY';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "email_notifications" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "in_app_notifications" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "payment_notifications" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "security_alerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "promotional_announcements" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "profile_visibility" TEXT NOT NULL DEFAULT 'PRIVATE';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "communication_preferences" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "data_processing_consent" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "account_closure_requested" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "closure_reason" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "default_event_category" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "default_event_visibility" TEXT NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "registration_auto_confirm" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "registration_open" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "reminder_lead_hours" INTEGER NOT NULL DEFAULT 24;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "default_ticket_kind" TEXT NOT NULL DEFAULT 'STANDARD';
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "default_ticket_price" DECIMAL(10,2);
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "payout_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "payout_method" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "transaction_alerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "preferred_categories" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "preferred_locations" TEXT;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "registration_confirmations" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "ticket_notifications" BOOLEAN NOT NULL DEFAULT true;
