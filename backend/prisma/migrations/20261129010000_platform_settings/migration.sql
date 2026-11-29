CREATE TABLE "platform_settings" (
  "id" TEXT NOT NULL DEFAULT 'platform',
  "event_approval_required" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by_id" UUID,
  CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_settings_singleton_check" CHECK ("id" = 'platform')
);

INSERT INTO "platform_settings" ("id", "event_approval_required", "updated_at") VALUES ('platform', false, CURRENT_TIMESTAMP);

ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
