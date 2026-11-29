-- Notification center: related registration, update timestamps, and preference flags.
ALTER TABLE "notifications"
  ADD COLUMN "registration_id" UUID,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_registration_id_fkey"
  FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");
CREATE INDEX "notifications_user_id_type_created_at_idx" ON "notifications"("user_id", "type", "created_at");

-- A reminder is only ever due once per participant and event.
CREATE UNIQUE INDEX "notifications_event_reminder_key"
  ON "notifications"("user_id", "event_id") WHERE "type" = 'EVENT_REMINDER';

ALTER TABLE "user_preferences"
  ADD COLUMN "notify_events" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notify_registrations" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notify_reminders" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notify_system" BOOLEAN NOT NULL DEFAULT true;
