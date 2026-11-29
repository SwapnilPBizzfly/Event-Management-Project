ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';

CREATE TYPE "EventStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PUBLISHED', 'COMPLETED', 'CANCELLED');

ALTER TABLE "users" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "events"
  ADD COLUMN "status" "EventStatus" NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN "rejection_reason" TEXT,
  ADD COLUMN "category_id" UUID;

CREATE TABLE "event_categories" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_activity_logs" (
  "id" UUID NOT NULL,
  "admin_id" UUID,
  "action" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "event_categories_name_key" ON "event_categories"("name");
CREATE INDEX "events_status_event_date_idx" ON "events"("status", "event_date");
CREATE INDEX "events_category_id_idx" ON "events"("category_id");
CREATE INDEX "admin_activity_logs_created_at_idx" ON "admin_activity_logs"("created_at");
CREATE INDEX "admin_activity_logs_admin_id_created_at_idx" ON "admin_activity_logs"("admin_id", "created_at");

ALTER TABLE "events" ADD CONSTRAINT "events_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "event_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
