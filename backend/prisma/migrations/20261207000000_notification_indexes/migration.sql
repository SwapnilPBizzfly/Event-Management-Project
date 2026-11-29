-- Notification center: keep payment/order notices idempotent and speed up
-- the combined user/type/read-status/date filters used by the inbox.
DELETE FROM "notifications" a
USING "notifications" b
WHERE a.ctid < b.ctid
  AND a."order_id" IS NOT NULL
  AND a."order_id" = b."order_id"
  AND a."user_id" = b."user_id"
  AND a."type" = b."type"
  AND a."title" = b."title";

CREATE UNIQUE INDEX "notifications_order_notice_key"
  ON "notifications"("user_id", "order_id", "type", "title")
  WHERE "order_id" IS NOT NULL;

CREATE INDEX "notifications_user_type_read_created_idx"
  ON "notifications"("user_id", "type", "read_at", "created_at");
