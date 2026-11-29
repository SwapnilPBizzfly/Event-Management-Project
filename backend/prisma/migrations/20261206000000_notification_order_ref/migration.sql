ALTER TABLE "notifications"
ADD COLUMN "order_id" UUID;

CREATE INDEX "notifications_order_id_idx" ON "notifications"("order_id");

ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_order_id_fkey"
FOREIGN KEY ("order_id") REFERENCES "orders"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
