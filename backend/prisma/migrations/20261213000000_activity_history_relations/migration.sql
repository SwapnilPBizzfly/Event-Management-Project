-- Activity history: real relationships, activity-specific statuses, server-side
-- instants, idempotency keys and explicit test-data tagging.

ALTER TABLE "admin_activity_logs"
  ADD COLUMN "actor_id" UUID,
  ADD COLUMN "actor_role" TEXT,
  ADD COLUMN "event_id" UUID,
  ADD COLUMN "registration_id" UUID,
  ADD COLUMN "order_id" UUID,
  ADD COLUMN "payment_id" UUID,
  ADD COLUMN "activity_type" TEXT,
  ADD COLUMN "status" TEXT,
  ADD COLUMN "dedupe_key" TEXT,
  ADD COLUMN "is_test_data" BOOLEAN NOT NULL DEFAULT false;

-- Backfill the canonical action/status values before making activity_type required.
UPDATE "admin_activity_logs"
SET "actor_id" = "admin_id",
    "activity_type" = CASE
      WHEN "action" = 'ATTENDANCE_UPDATED' AND "description" ~* 'as NOT[_ ]ATTENDED' THEN 'ATTENDANCE_NOT_MARKED'
      WHEN "action" = 'ATTENDANCE_UPDATED' AND "description" ~* 'as ATTENDED' THEN 'ATTENDANCE_MARKED'
      WHEN "action" = 'EVENT_EDITED' THEN 'EVENT_UPDATED'
      WHEN "action" = 'PAYMENT_VERIFIED' THEN 'PAYMENT_SUCCESSFUL'
      ELSE "action"
    END,
    "status" = CASE
      WHEN "action" = 'ATTENDANCE_UPDATED' AND "description" ~* 'as NOT[_ ]ATTENDED' THEN 'NOT ATTENDED'
      WHEN "action" = 'ATTENDANCE_UPDATED' AND "description" ~* 'as ATTENDED' THEN 'ATTENDED'
      WHEN "action" IN ('EVENT_CREATED', 'TICKET_CATEGORY_CREATED', 'ORDER_CREATED', 'PARTICIPANT_SUBSCRIBED') THEN 'CREATED'
      WHEN "action" = 'EVENT_PUBLISHED' THEN 'PUBLISHED'
      WHEN "action" IN ('EVENT_EDITED', 'TICKET_CATEGORY_UPDATED', 'TICKET_CATEGORY_STATUS_UPDATED') THEN 'UPDATED'
      WHEN "action" IN ('REGISTRATION_CREATED', 'REGISTRATION_REACTIVATED', 'REGISTRATION_CONFIRMED', 'FREE_REGISTRATION_CONFIRMED') THEN 'CONFIRMED'
      WHEN "action" IN ('PAYMENT_COLLECTED', 'PAYMENT_VERIFIED', 'PAYMENT_SUCCESSFUL', 'REFUND_PROCESSED') THEN 'SUCCESSFUL'
      WHEN "action" IN ('PAYMENT_FAILED', 'PAYMENT_SIGNATURE_INVALID', 'PAYMENT_ORDER_FAILED', 'REFUND_FAILED') THEN 'FAILED'
      WHEN "action" IN ('EVENT_CANCELLED', 'REGISTRATION_CANCELLED', 'ORDER_CANCELLED', 'PARTICIPANT_UNSUBSCRIBED', 'REFUND_REJECTED') THEN 'CANCELLED'
      WHEN "action" = 'EVENT_DELETED' THEN 'DELETED'
      WHEN "action" = 'ORDER_EXPIRED' THEN 'EXPIRED'
      WHEN "action" IN ('REFUND_REQUESTED', 'PAYMENT_INITIATED') THEN 'PENDING'
      ELSE 'UPDATED'
    END;

UPDATE "admin_activity_logs" AS a
SET "actor_role" = u."role"::text
FROM "users" AS u
WHERE a."actor_id" = u."id";

-- Structured entity references are preferred over description text.
UPDATE "admin_activity_logs" AS a
SET "event_id" = e."id"
FROM "events" AS e
WHERE a."event_id" IS NULL
  AND a."entity_type" = 'EVENT'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND a."entity_id"::uuid = e."id";

UPDATE "admin_activity_logs" AS a
SET "order_id" = a."entity_id"::uuid
WHERE a."order_id" IS NULL
  AND a."entity_type" = 'ORDER'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

UPDATE "admin_activity_logs" AS a
SET "registration_id" = a."entity_id"::uuid
WHERE a."registration_id" IS NULL
  AND a."entity_type" = 'REGISTRATION'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

UPDATE "admin_activity_logs" AS a
SET "payment_id" = a."entity_id"::uuid
WHERE a."payment_id" IS NULL
  AND a."entity_type" = 'PAYMENT'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

UPDATE "admin_activity_logs" AS a
SET "event_id" = o."event_id"
FROM "orders" AS o
WHERE a."event_id" IS NULL AND a."order_id" = o."id";

UPDATE "admin_activity_logs" AS a
SET "event_id" = tc."event_id"
FROM "ticket_categories" AS tc
WHERE a."event_id" IS NULL
  AND a."entity_type" = 'TICKET_CATEGORY'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND a."entity_id"::uuid = tc."id";

UPDATE "admin_activity_logs" AS a
SET "event_id" = o."event_id",
    "payment_id" = p."id"
FROM "payments" AS p
JOIN "orders" AS o ON o."id" = p."order_id"
WHERE a."event_id" IS NULL
  AND a."payment_id" IS NULL
  AND a."entity_type" = 'ORDER'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND a."entity_id"::uuid = p."order_id";

UPDATE "admin_activity_logs" AS a
SET "order_id" = rf."order_id",
    "payment_id" = rf."payment_id",
    "event_id" = o."event_id"
FROM "refunds" AS rf
JOIN "orders" AS o ON o."id" = rf."order_id"
WHERE a."entity_type" = 'REFUND'
  AND a."entity_id" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  AND a."entity_id"::uuid = rf."id";

-- Legacy rows without structured ids: only exact current-title matches for the
-- owning organizer are backfilled. Runtime code never parses descriptions.
UPDATE "admin_activity_logs" AS a
SET "event_id" = e."id"
FROM "events" AS e
WHERE a."event_id" IS NULL
  AND e."organizer_id" = a."admin_id"
  AND position(e."title" in a."description") > 0
  AND NOT EXISTS (
    SELECT 1 FROM "events" AS other
    WHERE other."id" <> e."id"
      AND other."organizer_id" = a."admin_id"
      AND position(other."title" in a."description") > 0
      AND length(other."title") > length(e."title")
  );

UPDATE "admin_activity_logs" AS a
SET "event_id" = e."id"
FROM "events" AS e
WHERE a."event_id" IS NULL
  AND a."admin_id" IS NULL
  AND e."title" ~* '^(Probe free|Probe venue|Free workflow event|Venue workflow event) [0-9]{10,}-[0-9a-fA-F]{3,}$'
  AND position(e."title" in a."description") > 0;

-- Historical probe data can outlive the records it referenced. Keep the log
-- row, but drop only relationship ids whose target no longer exists so the new
-- foreign keys can be added without deleting genuine history.
UPDATE "admin_activity_logs" AS a
SET "actor_id" = NULL
WHERE a."actor_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "users" AS u WHERE u."id" = a."actor_id");

UPDATE "admin_activity_logs" AS a
SET "event_id" = NULL
WHERE a."event_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "events" AS e WHERE e."id" = a."event_id");

UPDATE "admin_activity_logs" AS a
SET "registration_id" = NULL
WHERE a."registration_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "registrations" AS r WHERE r."id" = a."registration_id");

UPDATE "admin_activity_logs" AS a
SET "order_id" = NULL
WHERE a."order_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "orders" AS o WHERE o."id" = a."order_id");

UPDATE "admin_activity_logs" AS a
SET "payment_id" = NULL
WHERE a."payment_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "payments" AS p WHERE p."id" = a."payment_id");

-- Explicit, narrow markers only: no blind deletion and no name-based production filtering.
UPDATE "admin_activity_logs"
SET "is_test_data" = true
WHERE "metadata"->>'testData' = 'true'
   OR "description" ~* 'Live Probe registered for Probe (free|venue) [0-9]{10,}-[0-9a-fA-F]{3,}'
   OR "description" ~* '(Probe free|Probe venue|Alias ticket|Ticket management|Free workflow event|Venue workflow event) [0-9]{10,}-[0-9a-fA-F]{3,}'
   OR "description" ~* 'DEMO: Eventora Registration Walkthrough'
   OR "description" ~* 'TEST EVENT (0[1-9]|10) - (Product Design Meetup|Community Coffee Morning|React Workshop|Startup Pitch Night|Urban Photography Walk|Community Garden Day|Accessible Product Design|Local Makers Market|Winter Music Social|Volunteer Appreciation)';

ALTER TABLE "admin_activity_logs" ALTER COLUMN "activity_type" SET NOT NULL;

-- Existing values were written as UTC instants into a naive timestamp column.
ALTER TABLE "admin_activity_logs"
  ALTER COLUMN "created_at" TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "admin_activity_logs" ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "admin_activity_logs"
  ADD CONSTRAINT "admin_activity_logs_dedupe_key_key" UNIQUE ("dedupe_key"),
  ADD CONSTRAINT "admin_activity_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "admin_activity_logs_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "admin_activity_logs_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "admin_activity_logs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "admin_activity_logs_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "admin_activity_logs_actor_id_created_at_idx" ON "admin_activity_logs"("actor_id", "created_at");
CREATE INDEX "admin_activity_logs_event_id_created_at_idx" ON "admin_activity_logs"("event_id", "created_at");
CREATE INDEX "admin_activity_logs_registration_id_created_at_idx" ON "admin_activity_logs"("registration_id", "created_at");
CREATE INDEX "admin_activity_logs_order_id_created_at_idx" ON "admin_activity_logs"("order_id", "created_at");
CREATE INDEX "admin_activity_logs_payment_id_created_at_idx" ON "admin_activity_logs"("payment_id", "created_at");
CREATE INDEX "admin_activity_logs_activity_type_created_at_idx" ON "admin_activity_logs"("activity_type", "created_at");
CREATE INDEX "admin_activity_logs_status_created_at_idx" ON "admin_activity_logs"("status", "created_at");
CREATE INDEX "admin_activity_logs_is_test_data_created_at_idx" ON "admin_activity_logs"("is_test_data", "created_at");
