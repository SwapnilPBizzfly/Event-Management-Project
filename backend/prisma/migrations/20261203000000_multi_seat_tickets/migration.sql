-- One registration can represent several purchased seats. Each seat receives
-- its own signed QR ticket, so quantity must scale the number of passes.

DROP INDEX "digital_tickets_registration_id_key";
ALTER TABLE "digital_tickets" ADD COLUMN "seat_number" INTEGER;
UPDATE "digital_tickets" SET "seat_number" = 1 WHERE "seat_number" IS NULL;
CREATE UNIQUE INDEX "digital_tickets_registration_id_seat_number_key" ON "digital_tickets"("registration_id", "seat_number");
