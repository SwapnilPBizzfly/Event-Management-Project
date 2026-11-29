-- Create Event wizard: additive metadata and one-to-one detail tables.
-- Existing events keep their legacy fields and receive safe defaults.

-- CreateEnum
CREATE TYPE "EventCategoryOption" AS ENUM ('WORKSHOP', 'CONFERENCE', 'MEETUP', 'SEMINAR', 'CONCERT', 'WEBINAR', 'SPORTS', 'NETWORKING', 'OTHER');
CREATE TYPE "VenueType" AS ENUM ('PHYSICAL', 'ONLINE', 'HYBRID');
CREATE TYPE "MeetingPlatform" AS ENUM ('ZOOM', 'GOOGLE_MEET', 'MICROSOFT_TEAMS', 'WEBEX', 'OTHER');
CREATE TYPE "TicketAccessType" AS ENUM ('FREE', 'PAID');
CREATE TYPE "EventVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'UNLISTED');

-- AlterTable: events
ALTER TABLE "events"
  ADD COLUMN "category" "EventCategoryOption",
  ADD COLUMN "image_file" TEXT,
  ADD COLUMN "image_mime_type" TEXT,
  ADD COLUMN "visibility" "EventVisibility" NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN "venue_type" "VenueType",
  ADD COLUMN "ticket_access" "TicketAccessType",
  ADD COLUMN "terms_accepted" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: event_venues
CREATE TABLE "event_venues" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "venue_type" "VenueType" NOT NULL,
  "venue_name" TEXT,
  "address" TEXT,
  "city" TEXT,
  "state" TEXT,
  "postal_code" TEXT,
  "meeting_platform" "MeetingPlatform",
  "meeting_url" TEXT,
  "meeting_instructions" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable: event_tickets
CREATE TABLE "event_tickets" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "ticket_type" "TicketAccessType" NOT NULL,
  "price" DECIMAL(10, 2) NOT NULL DEFAULT 0,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "min_quantity" INTEGER NOT NULL DEFAULT 1,
  "max_quantity" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable: event_registration_settings
CREATE TABLE "event_registration_settings" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "enable_online_registration" BOOLEAN NOT NULL DEFAULT true,
  "require_organizer_approval" BOOLEAN NOT NULL DEFAULT false,
  "allow_registration_cancellation" BOOLEAN NOT NULL DEFAULT true,
  "enable_waitlist" BOOLEAN NOT NULL DEFAULT false,
  "send_registration_confirmation_email" BOOLEAN NOT NULL DEFAULT true,
  "accept_terms_and_conditions" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_registration_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "event_venues_event_id_key" ON "event_venues"("event_id");
CREATE UNIQUE INDEX "event_tickets_event_id_key" ON "event_tickets"("event_id");
CREATE UNIQUE INDEX "event_registration_settings_event_id_key" ON "event_registration_settings"("event_id");
CREATE INDEX "event_venues_venue_type_idx" ON "event_venues"("venue_type");
CREATE INDEX "event_tickets_ticket_type_idx" ON "event_tickets"("ticket_type");
CREATE INDEX "events_visibility_event_date_idx" ON "events"("visibility", "event_date");

-- AddForeignKey
ALTER TABLE "event_venues" ADD CONSTRAINT "event_venues_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_tickets" ADD CONSTRAINT "event_tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_registration_settings" ADD CONSTRAINT "event_registration_settings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Database-level guards matching the API validators.
ALTER TABLE "event_tickets" ADD CONSTRAINT "event_tickets_price_check" CHECK ("price" >= 0);
ALTER TABLE "event_tickets" ADD CONSTRAINT "event_tickets_quantity_check" CHECK ("min_quantity" >= 1 AND "max_quantity" >= "min_quantity");
ALTER TABLE "event_tickets" ADD CONSTRAINT "event_tickets_free_price_check" CHECK ("ticket_type" <> 'FREE' OR "price" = 0);
ALTER TABLE "event_registration_settings" ADD CONSTRAINT "event_registration_settings_terms_check" CHECK ("accept_terms_and_conditions" = true);
