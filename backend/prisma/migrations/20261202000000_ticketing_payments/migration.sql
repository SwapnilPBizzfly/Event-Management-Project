-- Additive migration: ticket catalog, orders, payments, refunds, digital tickets,
-- receipts, webhook deduplication, email outbox and organizer approval.

CREATE TYPE "TicketKind" AS ENUM ('FREE', 'STANDARD', 'PREMIUM', 'VIP');
CREATE TYPE "TicketCategoryStatus" AS ENUM ('DRAFT', 'ACTIVE', 'DISABLED');
CREATE TYPE "OrderStatus" AS ENUM ('CREATED', 'PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED');
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'CAPTURED', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED');
CREATE TYPE "PaymentMethod" AS ENUM ('UPI', 'CARD', 'NETBANKING', 'WALLET', 'EMI', 'UNKNOWN');
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');
CREATE TYPE "DigitalTicketStatus" AS ENUM ('VALID', 'CHECKED_IN', 'CANCELLED');
CREATE TYPE "RegistrationPaymentStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED');
CREATE TYPE "OrganizerApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "PaymentDocumentType" AS ENUM ('RECEIPT', 'TAX_INVOICE');
CREATE TYPE "WebhookEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED');
CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

ALTER TABLE "users"
  ADD COLUMN "organizer_status" "OrganizerApprovalStatus",
  ADD COLUMN "organizer_note" TEXT,
  ADD COLUMN "organizer_approved_at" TIMESTAMP(3),
  ADD COLUMN "organizer_approved_by_id" UUID;

CREATE INDEX "users_role_organizer_status_idx" ON "users"("role", "organizer_status");

ALTER TABLE "events"
  ADD COLUMN "registration_start_at" TIMESTAMP(3),
  ADD COLUMN "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tax_label" TEXT;

ALTER TABLE "admin_activity_logs"
  ADD COLUMN "entity_type" TEXT,
  ADD COLUMN "entity_id" TEXT,
  ADD COLUMN "metadata" JSONB;

CREATE INDEX "admin_activity_logs_entity_type_entity_id_created_at_idx" ON "admin_activity_logs"("entity_type", "entity_id", "created_at");

ALTER TABLE "platform_settings"
  ADD COLUMN "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN "tax_label" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "gstin" TEXT,
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN "receipt_prefix" TEXT NOT NULL DEFAULT 'RCP',
  ADD COLUMN "invoice_prefix" TEXT NOT NULL DEFAULT 'INV',
  ADD COLUMN "ticket_prefix" TEXT NOT NULL DEFAULT 'TKT',
  ADD COLUMN "registration_prefix" TEXT NOT NULL DEFAULT 'REG',
  ADD COLUMN "refund_approval_required" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "order_expiry_minutes" INTEGER NOT NULL DEFAULT 15;

ALTER TABLE "registrations"
  ADD COLUMN "registration_number" TEXT,
  ADD COLUMN "ticket_category_id" UUID,
  ADD COLUMN "order_id" UUID,
  ADD COLUMN "payment_status" "RegistrationPaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "confirmed_at" TIMESTAMP(3),
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancellation_reason" TEXT;

CREATE UNIQUE INDEX "registrations_registration_number_key" ON "registrations"("registration_number");
CREATE INDEX "registrations_order_id_idx" ON "registrations"("order_id");
CREATE INDEX "registrations_ticket_category_id_idx" ON "registrations"("ticket_category_id");
CREATE INDEX "registrations_payment_status_registered_at_idx" ON "registrations"("payment_status", "registered_at");

CREATE TABLE "ticket_categories" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "description" TEXT,
  "kind" "TicketKind" NOT NULL DEFAULT 'STANDARD',
  "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "early_bird_price" DECIMAL(10,2),
  "early_bird_ends_at" TIMESTAMP(3),
  "group_min_quantity" INTEGER,
  "group_price" DECIMAL(10,2),
  "quantity" INTEGER,
  "max_per_order" INTEGER NOT NULL DEFAULT 10,
  "sales_start_at" TIMESTAMP(3),
  "sales_end_at" TIMESTAMP(3),
  "status" "TicketCategoryStatus" NOT NULL DEFAULT 'ACTIVE',
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ticket_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ticket_categories_quantity_check" CHECK ("quantity" IS NULL OR "quantity" >= 0),
  CONSTRAINT "ticket_categories_max_per_order_check" CHECK ("max_per_order" > 0)
);

CREATE UNIQUE INDEX "ticket_categories_event_id_code_key" ON "ticket_categories"("event_id", "code");
CREATE INDEX "ticket_categories_event_id_status_idx" ON "ticket_categories"("event_id", "status");

CREATE TABLE "orders" (
  "id" UUID NOT NULL,
  "order_number" TEXT NOT NULL,
  "event_id" UUID NOT NULL,
  "participant_id" UUID NOT NULL,
  "ticket_category_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "subtotal" DECIMAL(10,2) NOT NULL,
  "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "tax" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(10,2) NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'CREATED',
  "idempotency_key" TEXT,
  "gateway_provider" TEXT NOT NULL DEFAULT 'razorpay',
  "gateway_order_id" TEXT,
  "expires_at" TIMESTAMP(3),
  "paid_at" TIMESTAMP(3),
  "failure_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "orders_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "orders_totals_check" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "total" >= 0)
);

CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");
CREATE UNIQUE INDEX "orders_idempotency_key_key" ON "orders"("idempotency_key");
CREATE UNIQUE INDEX "orders_gateway_order_id_key" ON "orders"("gateway_order_id");
CREATE INDEX "orders_participant_id_created_at_idx" ON "orders"("participant_id", "created_at");
CREATE INDEX "orders_event_id_status_idx" ON "orders"("event_id", "status");
CREATE INDEX "orders_status_expires_at_idx" ON "orders"("status", "expires_at");

CREATE TABLE "payments" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "gateway_payment_id" TEXT,
  "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
  "amount" DECIMAL(10,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "method" "PaymentMethod" NOT NULL DEFAULT 'UNKNOWN',
  "bank_reference" TEXT,
  "error_code" TEXT,
  "error_message" TEXT,
  "paid_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "verification_channel" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payments_gateway_payment_id_key" ON "payments"("gateway_payment_id");
CREATE INDEX "payments_order_id_created_at_idx" ON "payments"("order_id", "created_at");
CREATE INDEX "payments_status_created_at_idx" ON "payments"("status", "created_at");

CREATE TABLE "refunds" (
  "id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "gateway_refund_id" TEXT,
  "requested_by_id" UUID NOT NULL,
  "processed_by_id" UUID,
  "failure_reason" TEXT,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refunds_amount_check" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "refunds_gateway_refund_id_key" ON "refunds"("gateway_refund_id");
CREATE INDEX "refunds_order_id_created_at_idx" ON "refunds"("order_id", "created_at");
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");

CREATE TABLE "digital_tickets" (
  "id" UUID NOT NULL,
  "registration_id" UUID NOT NULL,
  "ticket_number" TEXT NOT NULL,
  "qr_token" TEXT NOT NULL,
  "status" "DigitalTicketStatus" NOT NULL DEFAULT 'VALID',
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "checked_in_at" TIMESTAMP(3),
  "checked_in_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "digital_tickets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "digital_tickets_registration_id_key" ON "digital_tickets"("registration_id");
CREATE UNIQUE INDEX "digital_tickets_ticket_number_key" ON "digital_tickets"("ticket_number");
CREATE UNIQUE INDEX "digital_tickets_qr_token_key" ON "digital_tickets"("qr_token");
CREATE INDEX "digital_tickets_status_issued_at_idx" ON "digital_tickets"("status", "issued_at");

CREATE TABLE "payment_documents" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "type" "PaymentDocumentType" NOT NULL,
  "number" TEXT NOT NULL,
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "subtotal" DECIMAL(10,2) NOT NULL,
  "tax" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(10,2) NOT NULL,
  "billing_name" TEXT NOT NULL,
  "billing_email" TEXT NOT NULL,
  "line_items" JSONB NOT NULL,
  "tax_label" TEXT,
  "gstin" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_documents_number_key" ON "payment_documents"("number");
CREATE UNIQUE INDEX "payment_documents_order_id_type_key" ON "payment_documents"("order_id", "type");
CREATE INDEX "payment_documents_issued_at_idx" ON "payment_documents"("issued_at");

CREATE TABLE "webhook_events" (
  "id" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "WebhookEventStatus" NOT NULL DEFAULT 'RECEIVED',
  "error" TEXT,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "webhook_events_event_id_key" ON "webhook_events"("event_id");
CREATE INDEX "webhook_events_status_received_at_idx" ON "webhook_events"("status", "received_at");

CREATE TABLE "email_outbox" (
  "id" UUID NOT NULL,
  "to" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "template" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sent_at" TIMESTAMP(3),
  CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_outbox_status_created_at_idx" ON "email_outbox"("status", "created_at");

ALTER TABLE "users" ADD CONSTRAINT "users_organizer_approved_by_id_fkey" FOREIGN KEY ("organizer_approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_ticket_category_id_fkey" FOREIGN KEY ("ticket_category_id") REFERENCES "ticket_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_categories" ADD CONSTRAINT "ticket_categories_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_ticket_category_id_fkey" FOREIGN KEY ("ticket_category_id") REFERENCES "ticket_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_processed_by_id_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "digital_tickets" ADD CONSTRAINT "digital_tickets_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "digital_tickets" ADD CONSTRAINT "digital_tickets_checked_in_by_id_fkey" FOREIGN KEY ("checked_in_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payment_documents" ADD CONSTRAINT "payment_documents_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
