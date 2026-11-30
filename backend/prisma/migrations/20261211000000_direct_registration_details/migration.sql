-- Direct registrations (free and pay-at-venue) can reserve several seats and
-- carry a server-calculated charge. Checkout orders keep their own quantity;
-- existing rows default to one seat and no charge, so no data is rewritten.

ALTER TABLE "registrations" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "registrations" ADD COLUMN "total_amount" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "registrations" ADD COLUMN "payment_method" TEXT;
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_quantity_positive" CHECK ("quantity" > 0);

UPDATE "registrations"
SET "payment_method" = CASE WHEN "payment_status" = 'NOT_REQUIRED' THEN 'FREE' ELSE 'ONLINE' END
WHERE "payment_method" IS NULL;

CREATE INDEX "registrations_event_id_payment_method_idx" ON "registrations"("event_id", "payment_method");
