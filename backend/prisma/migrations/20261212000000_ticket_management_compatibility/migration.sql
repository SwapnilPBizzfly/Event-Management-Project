-- Ticket-management compatibility layer.
-- The canonical ticket table remains ticket_categories. This migration adds a
-- database-level uniqueness guard for category names and a read-only view that
-- exposes the descriptive ticket-type columns required by management reports.
-- No existing rows are deleted, renamed or rewritten.

CREATE UNIQUE INDEX IF NOT EXISTS "ticket_categories_event_name_key"
  ON "ticket_categories" ("event_id", lower("name"));

CREATE VIEW "ticket_types" AS
SELECT
  tc."id",
  tc."event_id",
  tc."name" AS "ticket_name",
  tc."code" AS "ticket_code",
  tc."description",
  tc."kind"::text AS "ticket_type",
  tc."price",
  COALESCE(SUM(COALESCE(o."quantity", 1)) FILTER (
    WHERE r."status" = 'REGISTERED'
      AND r."payment_status" IN ('NOT_REQUIRED', 'PENDING', 'PAID')
  ), 0)::int AS "sold_quantity",
  tc."quantity" AS "total_quantity",
  tc."max_per_order" AS "max_per_participant",
  tc."sales_start_at" AS "sales_start_date",
  tc."sales_end_at" AS "sales_end_date",
  CASE
    WHEN tc."price" > 0 AND tc."early_bird_price" IS NOT NULL
      THEN round(((tc."price" - tc."early_bird_price") / tc."price") * 100, 2)
    ELSE NULL
  END AS "early_bird_discount",
  tc."early_bird_ends_at" AS "early_bird_end_date",
  CASE
    WHEN tc."price" > 0 AND tc."group_price" IS NOT NULL
      THEN round(((tc."price" - tc."group_price") / tc."price") * 100, 2)
    ELSE NULL
  END AS "group_discount",
  tc."group_min_quantity",
  CASE WHEN tc."status" IN ('DISABLED', 'DRAFT') THEN 'INACTIVE' ELSE 'ACTIVE' END AS "status",
  tc."sort_order",
  tc."created_at",
  tc."updated_at"
FROM "ticket_categories" tc
LEFT JOIN "registrations" r ON r."ticket_category_id" = tc."id"
LEFT JOIN "orders" o ON o."id" = r."order_id"
GROUP BY tc."id";
