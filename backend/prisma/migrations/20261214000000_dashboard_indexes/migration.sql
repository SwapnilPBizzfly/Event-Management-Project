-- Dashboard statistics are always scoped to the signed-in organizer and
-- grouped by registration lifecycle/payment state. These composite indexes
-- keep those grouped queries and the registration trends responsive.
CREATE INDEX IF NOT EXISTS "events_organizer_id_event_date_idx" ON "events"("organizer_id", "event_date");
CREATE INDEX IF NOT EXISTS "registrations_event_id_status_payment_status_idx" ON "registrations"("event_id", "status", "payment_status");
CREATE INDEX IF NOT EXISTS "registrations_event_id_registered_at_idx" ON "registrations"("event_id", "registered_at");
