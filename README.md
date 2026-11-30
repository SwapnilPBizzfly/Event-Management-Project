# Eventora - Smart Event Management Platform

Eventora is a responsive event discovery, ticketing and registration platform with separate, layered frontend and backend workspaces. Participants can browse events, choose free or paid ticket categories, check out through Razorpay, download signed QR tickets and receipts, manage cancellations and refunds, and receive notifications. Organizers can publish events, manage ticket pricing and capacity, verify tickets at the door, review finance dashboards, and process refunds for their own events. The platform has exactly two roles: organizer and participant.

## Stack

- **Frontend:** React 19, Vite 6.4, React Router 7.18, Axios, Tailwind CSS 3, Lucide icons
- **Backend:** Node.js, Express 5, JWT, bcryptjs, Zod, Helmet, express-rate-limit, Razorpay SDK, Nodemailer, QRCode, PDFKit
- **Database:** PostgreSQL with Prisma 6.19
- **Tests/tooling:** Vitest 5, Supertest, Testing Library, nodemon, concurrently

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full Vercel (frontend) + Render (backend) + Neon (Postgres) click-through guide. `frontend/vercel.json`, root `vercel.json`, and `render.yaml` hold the platform configuration.

## Repository structure

```text
Event Management Project/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   ├── seed.js
│   │   └── seed-test-events.js
│   ├── src/
│   │   ├── config/          # environment and shared Prisma client
│   │   ├── controllers/     # thin HTTP handlers
│   │   ├── services/        # business rules and transactions
│   │   ├── repositories/    # all Prisma data access
│   │   ├── routes/          # endpoint definitions only
│   │   ├── middleware/      # auth, roles, errors
│   │   ├── validators/      # Zod schemas and UUID validation
│   │   ├── utils/           # HTTP errors and redacted logging
│   │   ├── jobs/            # 24-hour event reminder job
│   │   ├── app.js
│   │   └── server.js
│   └── tests/
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── public/
│   └── src/
│       ├── assets/          # reserved for imported images/fonts
│       ├── components/
│       │   ├── common/      # shared UI and guards
│       │   ├── layout/      # navigation shells
│       │   ├── dashboard/   # dashboard shell and dashboard cards
│       │   ├── notifications/
│       │   └── home/
│       ├── pages/
│       │   ├── auth/
│       │   ├── organizer/   # ticket catalog, finance and check-in
│       │   ├── participant/ # checkout, payments and digital tickets
│       ├── routes/          # AppRoutes.jsx
│       ├── services/        # centralized API clients
│       ├── hooks/
│       ├── context/
│       ├── utils/
│       ├── styles/
│       ├── App.jsx
│       └── main.jsx
├── scripts/                 # root-anchored npm dispatcher + demo registration seed
├── .env.example
├── nodemon.json
├── vitest.config.mjs
├── package.json
└── README.md
```

There is one Vite app: `frontend/`. The root `package.json` is a private npm workspace root; `backend/package.json` and `frontend/package.json` declare each workspace's own scripts and dependencies. Dependencies are hoisted by the root install, so run `npm install` once from the project root.

## Prerequisites

- Node.js 20.19.0 or later and npm 10 or later (developed and tested on Node v24.18.0 / npm 11.16.0)
- PostgreSQL 15 or later, running locally or hosted
- Git (optional)

## Environment configuration

Start from the templates; never overwrite an existing `.env` with a template or print secret values.

```powershell
Copy-Item .env.example .env
```

The project-root `.env` is the canonical local development file. Backend code loads it first, then optionally loads `backend/.env` for isolated backend deployments; real process variables take precedence. Vite also reads the root `.env` through `envDir`.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Backend/Prisma | PostgreSQL connection string |
| `JWT_SECRET` | Backend | JWT signing secret, at least 32 characters |
| `PORT` | Backend | API port, default `8080` |
| `NODE_ENV` | Backend | Runtime mode, e.g. `development` or `production` |
| `CLIENT_URL` | Backend | Frontend origin allowed by CORS, normally `http://127.0.0.1:5174` |
| `VITE_API_URL` | Frontend | Browser-facing API base URL, normally `http://localhost:8080/api` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed scripts | Organizer identity for local seeding |
| `RAZORPAY_KEY_ID` | Backend/client via API | Public test/live key ID returned by `/api/payments/config` |
| `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Backend only | Server-side Razorpay secret and webhook HMAC secret; never exposed to the browser |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Backend email worker | Optional SMTP delivery for the durable email outbox |
| `UPLOAD_DIR` | Backend | Optional profile-photo upload root; defaults to `backend/uploads` |

Generate a JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Only `VITE_API_URL` and the Razorpay key ID (returned by the authenticated `/api/payments/config` endpoint) are exposed to the browser. Database URLs, JWT secrets, payment secrets, webhook secrets, SMTP credentials, and admin seed passwords are never imported by frontend code. See `backend/.env.example`, `frontend/.env.example`, and `PAYMENT_SETUP.md` for workspace templates and the Razorpay sandbox checklist.

### Razorpay, webhook and email sandbox setup

1. Use **Test mode** keys in Razorpay and set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in the project-root `.env`. Restart the API after changing them because the gateway client is cached. Leave all three empty to exercise free orders and the rest of the app without online payments; paid checkout then returns a clear `503` instead of pretending to succeed.
2. Events with an `ACTIVE` ticket category must use `/checkout/:eventId`; direct registration returns `409` so a paid online seat cannot be confirmed without gateway verification. Free ticket categories are confirmed in the same checkout transaction. Events with `collectMoney` and a positive `amountPerPerson` but no active ticket categories use direct registration and reserve seats with `paymentStatus: PENDING` and `paymentMethod: AT_VENUE` — the amount is collected by the organizer at the venue, so no gateway verification is implied. Events with no tickets or venue collection register directly for free. All direct registrations issue signed QR tickets.
3. In the Razorpay dashboard, set the webhook URL to a publicly reachable HTTPS endpoint ending in `/api/payments/webhook` (for local testing, forward port `8080` through a tunnel). Use the exact same webhook secret as `RAZORPAY_WEBHOOK_SECRET` and subscribe to `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`. The route consumes the raw request body, verifies the HMAC with a timing-safe comparison, and deduplicates using a digest of the signed body (not the unsigned event-ID header). Unhandled events are marked `IGNORED` so a later retry can still be claimed; failed attempts are retryable.
4. Run a paid checkout with a Razorpay test card. Confirmation only happens after `/api/payments/verify` validates the checkout signature and the fulfillment transaction re-reads the captured payment, amount, currency and status from Razorpay. Check `/api/payments/orders`, `/api/payments/tickets`, the signed QR/PDF endpoints, organizer ticket verification, and the receipt/tax invoice before calling the flow healthy.
5. Refund tests depend on `refundApprovalRequired` in platform settings. Participants request a refund; if approval is required, the organizer of that event reviews and processes it from the organizer finance view. Organizer-issued refunds process immediately. The gateway refund is issued server-side and provider webhooks update the final state.
6. SMTP is optional. Configure `SMTP_*` and `MAIL_FROM` for a sandbox such as Mailtrap; `SMTP_SECURE=false` with port `587` means STARTTLS, while `true` is typically port `465`. Without SMTP settings, messages stay in the durable `email_outbox` and in-app notifications are still written. The API starts the outbox/payment-expiry worker on boot and runs it every 60 seconds.
7. Organizer signup is self-service and active immediately. The `ADMIN_*` variables only seed the first organizer account; seeded passwords must be at least 12 characters.

## Database setup

Create the database using a PostgreSQL administrator account:

```powershell
createdb -U postgres event_registration_db
```

Or in `psql`: `CREATE DATABASE event_registration_db;`. Use a `DATABASE_URL` like `postgresql://postgres:YOUR_PASSWORD@localhost:5432/event_registration_db?schema=public`.

From the project root:

```powershell
npm install
npm run prisma:generate
npm run prisma:deploy
```

To provision the organizer and sample upcoming events, set the `ADMIN_*` variables in `.env` (`ADMIN_PASSWORD` must be at least 12 characters), then run:

```powershell
npm run db:seed
```

Optional repeatable UI fixtures:

```powershell
npm run db:seed:test-events
```

### Demo registration records (manager walkthrough)

To prepare 10 successful, database-backed registrations through the **real application APIs**, start the stack (`npm run dev`) and run:

```powershell
npm run db:seed:demo-registrations
```

The script signs up 10 clearly labelled demo participants (`demo.participant.01@eventora.demo` … `.10`, password `DemoParticipant@2026`), reuses or creates one event titled `DEMO: Eventora Registration Walkthrough`, creates a `DEMOFREE` free ticket category, and completes each checkout through `POST /api/payments/orders`. The application's own fulfillment transaction confirms every order, issues a digital ticket, and produces a persisted `REGISTERED` / `NOT_REQUIRED` registration with a real registration number and order number. The script is idempotent: re-running it reuses confirmed records instead of duplicating them. `DEMO_SEED_COUNT` overrides the default count (maximum 50).

These are **demo records, not real customers or real gateway payments**. No Razorpay credentials are required or fabricated; free ticket orders carry no payment transaction reference because none is collected. The seeded organizer (`ADMIN_EMAIL`) owns the demo event so the values appear in its dashboard and finance endpoints. Remove or relabel these records before presenting the environment as production data.

### Activity history and test data

Organizer activity history is database-backed and automatically excludes rows flagged `isTestData=true`; the API only exposes them when a test run requests `includeTestData=true`. To inspect or remove leftover test/probe activity rows, run `npm run db:cleanup:test-activity` (dry-run by default). Add `-- --apply` to delete, and optionally `-- --include-legacy` to also match precise old orphan markers. The script never deletes non-activity records or rows by a bare event/ticket name.

Seed guards: `ALLOW_TEST_DATA=true` is required to create test/demo records in production (`db:seed:test-events`, `db:seed:demo-registrations`), `ALLOW_DEMO_DATA=true` allows the standard seed's sample events in production, and `ALLOW_TEST_DATA_CLEANUP=true` is required to run the activity cleanup in production.

Migrations in `backend/prisma/migrations` are additive and preserve existing data. Do not run `prisma migrate reset` against a database you want to keep. To create a new development migration, use `npm run prisma:migrate -- --name <name>`.

## Commands

Every script is re-anchored to the project root by `scripts/run.js`, so commands work from the root, `backend/`, and `frontend/`. Launch them from inside this repository.

### Root

```powershell
npm install
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start backend with nodemon and frontend with Vite using `concurrently` |
| `npm run server` | Start only the backend with nodemon |
| `npm run client` | Start only Vite on port `5174` |
| `npm run dev:status` | Show which development processes and ports are in use |
| `npm run dev:stop` | Stop only this project's development processes, leaving unrelated processes alone |
| `npm run dev:restart` | Stop this project's development processes and start a fresh `dev` stack |
| `npm run build` | Build the production frontend into `dist/` |
| `npm run preview` | Preview the production frontend build on port `5174` |
| `npm run start` | Start the backend API without nodemon |
| `npm test` | Run backend and frontend tests |
| `npm run prisma:generate` | Generate the Prisma client |
| `npm run prisma:migrate -- --name <name>` | Create and apply a development migration |
| `npm run prisma:deploy` | Apply checked-in migrations without resetting data |
| `npm run db:seed` | Seed the organizer and example events |
| `npm run db:seed:test-events` | Seed repeatable UI test events |
| `npm run db:seed:demo-registrations` | Create/reuse 10 confirmed demo registrations through the public APIs |

### Backend workspace

```powershell
cd backend
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Backend only, with nodemon |
| `npm run start` | Backend API only |
| `npm run test` | Backend integration tests only |
| `npm run prisma:generate` | Generate the Prisma client |
| `npm run prisma:migrate` | Development migration |
| `npm run prisma:deploy` | Apply checked-in migrations |

### Frontend workspace

```powershell
cd frontend
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server only |
| `npm run build` | Production frontend build |
| `npm run preview` | Preview the production build |
| `npm test` | Frontend component tests only |

The frontend runs at `http://127.0.0.1:5174`; the API defaults to `http://localhost:8080`. Health check: `http://localhost:8080/api/health`. Vite uses `strictPort: true`. Before starting development processes, the launcher checks ports `5174` and `8080` and refuses to start if a port is occupied; identify the listener before stopping anything. Stop the full stack with `Ctrl+C` in the terminal that started it.

## Dependency integrity

The root `package.json` keeps `npm audit` at zero vulnerabilities. Its `overrides` pin patched transitive versions of `deepmerge-ts`, `effect`, and `minimatch` while retaining Prisma 6 and nodemon; do not remove them without re-running `npm audit`. It also pins root Vite 6.4 so Vitest 5 and the frontend use the same Vite major version. Install scripts for esbuild and Prisma are explicitly approved in `allowScripts`; after changing dependency versions, review pending scripts with `npm approve-scripts --allow-scripts-pending` rather than disabling them globally.

## API architecture

Requests flow through one path:

```text
backend/src/routes/*.js
  → controllers (request parsing and response shape)
  → services (business rules, validation of state, transactions)
  → repositories (Prisma queries)
  → PostgreSQL
```

Cross-cutting concerns live in `middleware/` (authentication, role checks, errors), `validators/` (Zod schemas and UUID params), `config/` (environment, the single shared `PrismaClient`, and the sole Razorpay SDK wrapper), `utils/` (typed HTTP errors, money and secret-redacted logs), and `jobs/` (scheduled reminders). There is exactly one `new PrismaClient()` in the codebase.

The frontend uses `frontend/src/services/api.js` as the single Axios instance with the env-based base URL and auth interceptor. Feature services call that client; components and pages do not embed backend URLs or secrets. Route composition lives in `frontend/src/routes/AppRoutes.jsx`.

## UI and validation

The Gather design tokens are defined in `frontend/src/styles/global.css`: primary `#5144E8`, secondary `#7939E8`, ink `#17243A`, canvas `#F7F8FC`, and white. Light and dark themes are persisted per account in `user_preferences` and applied through `data-theme`. Shared UI primitives in `frontend/src/components/common/ui.jsx` cover buttons, fields, loading and skeleton states, empty/error states, confirmation modals, toasts, tables, and pagination.

Forms use `frontend/src/utils/validation.js` for matching client-side and server-side rules. `frontend/src/services/api.js` converts Zod issue paths into per-field errors. Every form shows inline errors, disables its submit button while saving, preserves entered values on failure, and surfaces server messages in a visible notice without logging secrets.

All endpoints return JSON shaped as `{ success, data?, message? }`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create participant account |
| POST | `/api/auth/login` | Public | Login and receive JWT |
| GET | `/api/auth/me` | Authenticated | Current account |
| GET | `/api/health` | Public | Health check |
| GET | `/api/events` | Public | Events with search, date, availability, and pagination filters |
| GET | `/api/events/:id` | Public | Event details |
| POST | `/api/events` | Organizer | Create event |
| PUT | `/api/events/:id` | Organizer | Update event |
| PATCH / DELETE | `/api/events/:id` | Organizer | Cancel event, retaining history |
| GET | `/api/events/:eventId/registrations` | Organizer | Attendee list for one event |
| POST | `/api/registrations/:eventId` | Participant | Register with row lock and capacity check |
| GET | `/api/registrations/my` | Participant | Own registrations, with `eventId` and `paymentStatus` filters |
| GET | `/api/registrations/:registrationId` | Participant | Own registration detail with ticket category and tickets |
| GET | `/api/registrations/:registrationId/confirmation/pdf` | Participant | Own signed registration confirmation PDF |
| POST | `/api/registrations` with `eventId` | Participant | Body-based registration alias for the same guarded service |
| DELETE | `/api/registrations/:registrationId` | Participant | Cancel own registration and release seats |
| GET | `/api/organizer/dashboard` | Organizer | Dashboard summary |
| GET | `/api/organizer/events` | Organizer | Filtered organizer event list |
| GET / POST | `/api/organizer/events/:eventId/tickets` | Organizer | Ticket categories for an owned event |
| PUT / DELETE | `/api/organizer/tickets/:id` | Organizer | Update or delete an owned ticket category |
| PATCH | `/api/organizer/tickets/:id/status` | Organizer | Activate or deactivate an owned ticket category |
| GET | `/api/organizer/events/:eventId/participants` | Organizer | Attendee list for one owned event |
| GET | `/api/organizer/participants` | Organizer | All owned-event participants with event, status, payment and attendance filters |
| GET | `/api/organizer/participants/export` | Organizer | Filtered participant CSV export |
| POST | `/api/organizer/participants/:registrationId/payments/collect` | Organizer | Mark a pending Pay-at-Venue registration as collected |
| GET | `/api/organizer/payments` | Organizer | Payments across owned events |
| GET | `/api/organizer/history` | Organizer | Organizer activity history |
| GET | `/api/organizer/feedback` | Organizer | Organizer feedback |
| PATCH | `/api/organizer/events/:id/attendance/:registrationId` | Organizer | Update attendance |
| GET | `/api/search` | Authenticated | Role-aware global search |
| GET | `/api/participant/dashboard` | Participant | Registration counts |
| GET | `/api/notifications` | Authenticated | Paginated notification center |
| GET | `/api/notifications/unread-count` | Authenticated | Unread count |
| PATCH | `/api/notifications/read-all` | Authenticated | Mark all read |
| POST | `/api/notifications/bulk-read` | Authenticated | Mark selected read |
| DELETE | `/api/notifications/bulk-delete` | Authenticated | Delete selected notices |
| PATCH | `/api/notifications/:id/read` | Authenticated | Mark one read |
| PATCH | `/api/notifications/:id/unread` | Authenticated | Mark one unread |
| DELETE | `/api/notifications/:id` | Authenticated | Delete one notice |
| GET / POST / DELETE | `/api/subscriptions` | Participant | New-event subscription state |
| POST | `/api/feedback` | Participant | Submit feedback after an attended event ends |
| GET / PUT | `/api/profile` | Authenticated | Profile |
| PUT | `/api/profile/password` | Authenticated | Change password; earlier password-bound tokens stop working |
| GET / POST / DELETE | `/api/profile/photo` | Authenticated | Read, upload, or remove a profile photo (2 MB PNG/JPEG/WebP, content sniffed) |
| GET / PUT | `/api/settings/preferences` | Authenticated | Theme and notification preferences |
| GET | `/api/tickets/events/:eventId` | Public | Published ticket categories with live availability and effective pricing |
| GET / POST | `/api/tickets/organizer/events/:eventId` | Organizer | Ticket catalog management |
| PUT / DELETE | `/api/tickets/:id` | Organizer | Ticket category update/delete alias |
| PATCH | `/api/tickets/:id/status` | Organizer | Ticket status alias |
| GET | `/api/participant/events`, `/api/participant/events/:id`, `/api/participant/events/:eventId/tickets` | Participant | Published event browse/detail/ticket aliases |
| GET / POST | `/api/participant/registrations` | Participant | Own registrations and body-based registration alias |
| GET / POST | `/api/participant/registrations/:registrationId`, `/api/participant/registrations/:registrationId/cancel` | Participant | Own registration detail/cancel aliases |
| GET | `/api/participant/payments` | Participant | Own orders alias |
| GET | `/api/payments/config` | Authenticated | Gateway availability and public Razorpay key ID |
| POST | `/api/payments/orders`, `/api/payments/create-order` | Participant | Price server-side, hold seats, create a gateway order or confirm a free order |
| GET | `/api/payments/orders`, `/api/payments/orders/:orderId` | Participant | Own orders and authoritative order detail |
| POST | `/api/payments/verify` | Participant | Verify checkout HMAC, re-read the captured payment, then fulfill |
| POST | `/api/payments/:orderId/failure`, `/api/payments/:orderId/cancel` | Participant | Own-order failure/cancellation with seat release |
| GET | `/api/payments/tickets`, `/api/payments/documents` | Participant | Signed QR tickets and receipts/tax invoices |
| POST | `/api/payments/refunds` | Participant / Organizer | Request a refund for an owned paid order |
| GET | `/api/payments/refunds/pending` | Organizer | Pending refund queue scoped to the organizer's events |
| POST | `/api/payments/refunds/:id/process`, `/api/payments/refunds/:id/reject` | Organizer | Approve once through the gateway, or reject, for an owned event |
| GET | `/api/payments/organizer/analytics`, `/api/payments/organizer/orders`, `/api/payments/organizer/payments` | Organizer | Scoped finance views |
| POST | `/api/payments/tickets/verify` | Organizer | Check in a signed QR ticket owned by the organizer |
| POST | `/api/payments/webhook` | Public, HMAC-signed | Razorpay webhook with signature verification and idempotency |

The `/api/organizer/*` and `/api/participant/*` resource paths above are thin aliases over the same controllers and services as the legacy routes; validation, ownership, pricing, and inventory rules have one implementation. Public event details include approved, published, and completed events, including past events. Cancelled and unpublished events stay private to their organizer. All list endpoints that can grow return a named list (`events`, `registrations`, `activities`, or `notifications`) plus `pagination`, with bounded `page`/`limit` values. Validation failures return `{ success: false, errors: [{ path, message }] }`, which the frontend maps to individual fields.

The platform has exactly two roles: `ORGANIZER` and `PARTICIPANT`. Organizer signup creates an active `ORGANIZER` account that can publish events immediately; there is no separate platform administrator, approval console, or `/admin/*` route. Participant and organizer authorization are enforced at every state-changing API boundary.

## Data and concurrency

Prisma models use UUID primary keys, unique email and event/participant pairs, indexes, and explicit delete behavior. Registration runs in a PostgreSQL transaction after `SELECT ... FOR UPDATE` locks the event row; capacity and duplicate status are checked under that lock. Re-registration reactivates a cancelled row, and cancellation uses the same lock to release a seat safely. Activity logs preserve registration, cancellation, and reactivation history even though the unique event/participant constraint keeps one registration row per pair. Dates in event filters are bound as timezone-free UTC values because `event_date` is `TIMESTAMP WITHOUT TIME ZONE`.

Checkout also runs under the event row lock. Capacity counts seats, not rows: one registration can reserve several seats through `order.quantity`, and one signed QR ticket is issued per seat. Pending, failed, expired, cancelled, paid and refunded orders have explicit state transitions; failure, cancellation and expiry use conditional updates so a late callback can never overwrite a verified payment. The trusted fulfillment transaction re-checks the order under a row lock, requires a captured gateway payment with matching amount, currency and refund status, prevents payment reuse, issues tickets/documents once, and queues notifications outside the transaction. Refunds reserve the remaining captured amount under a payment row lock, and only one approval can claim a request for the gateway call.

Notifications respect user preferences and suppress identical event/registration-linked messages created within a five-minute window. Notification delivery is isolated from the primary transaction so a notification failure cannot roll back a successful registration or payment. The 24-hour reminder job runs at startup and every minute, checks each user/event/type once, and catches events missed during a short restart; long outages past the reminder window are not replayed. New JWTs include a password fingerprint so changing a password invalidates previously issued tokens. Confirmation email is durable in `email_outbox`; its optional SMTP worker claims rows with `FOR UPDATE SKIP LOCKED`, so multiple workers do not send the same message twice.

The optional `users.photoUrl` column is additive and server-written; upload filenames are derived from the authenticated user id and file content is checked against the declared image type. Two database-level objects are represented in checked-in migration SQL but not expressed in `schema.prisma`: the `events_capacity_check` constraint and the partial unique index used for reminder deduplication. The ticket compatibility migration adds a case-insensitive `(event_id, lower(name))` unique index and a read-only `ticket_types` view over canonical `ticket_categories`; it preserves existing ticket rows. `prisma migrate deploy` applies all checked-in migrations on a fresh database and is non-destructive on an existing one; avoid regenerating migrations with `prisma migrate dev` against a drifted schema unless you review the generated SQL. Migration SQL must be UTF-8 without a BOM because PostgreSQL rejects a leading byte-order mark.

## Tests

With PostgreSQL running and migrations applied:

```powershell
npm test
```

Root tests run both workspaces; `npm test` from `backend/` or `frontend/` runs only that workspace. The current suite has 230 passing tests across 39 files. It exercises authentication, role authorization, token invalidation after password changes, strict boolean/UUID/pagination validation, country-aware mobile numbers, participant input defaults, shared form validators and accessible controls, real-data dashboard analytics, event capacity edits, duplicate registration, cancellation ownership and seat release, reactivation, date/availability filtering, notifications, preferences, post-event feedback, and two simultaneous requests for the final seat. Ticket coverage includes 12-field create/edit validation, early-bird/group percentages, free/paid categories, activation, availability, sold-seat guards, and organizer ownership. Workflow coverage checks the requested organizer/participant aliases, registration filters/details/confirmation PDF, CSV export, and Pay-at-Venue collection conflicts. Payment coverage includes signed QR tamper rejection, signature failure, free checkout with one ticket per seat and idempotent replay, ownership checks, legacy paid-event gating, currency/refund rejection, signed webhook replay/retry, and a concurrent refund approval race. Integration tests create and clean up uniquely named records in the configured database; provider calls are stubbed only in those tests, never in application code.

The production build succeeds with route-level code splitting (dashboards, forms, settings, notifications, checkout and tickets load as separate chunks). Prisma validation, client generation and migration deployment were re-run after the ticketing migration; `npm audit` previously reported 0 vulnerabilities. Earlier headless sweeps covered public, participant and organizer layouts across 320–1920 px with no console errors, warnings, exceptions, rate-limit responses, or horizontal overflow; mobile layouts use a compact navbar with a slide-out menu and single-column cards/tables. Vitest uses the thread pool to avoid intermittent worker-fork crashes on Windows/OneDrive. The newly added payment pages compile in the production bundle; a live browser and Razorpay sandbox sweep still requires keys and a public webhook endpoint.

## Troubleshooting

- **`Port 5174 is already in use` / `Port 8080 is already in use`**: the launcher identifies the owner. If it belongs to this project, `dev`, `server`, `start` and `client` reuse it instead of failing; run `npm run dev:status` to see the PIDs, or `npm run dev:restart` to stop them and start a fresh stack. If an unrelated process owns the port, inspect it before stopping anything, or change `PORT` in `.env`.
- **`Development commands must be launched inside the Eventora project`**: `cd` into the project root, `backend/`, or `frontend/` and retry.
- **`DATABASE_URL and a JWT_SECRET of at least 32 characters are required`**: check the root `.env` (or an optional `backend/.env` override).
- **`Database connection failed`**: PostgreSQL is not running, `DATABASE_URL` is wrong, or migrations have not been applied. Run `npm run prisma:deploy`.
- **`Internal server error` in the browser**: check that `VITE_API_URL` points to the API base URL including `/api`.
- **Missing Tailwind styles after a config change**: confirm `frontend/tailwind.config.js` points at `frontend/index.html` and `frontend/src/**/*.{js,jsx}`.
- **Stale processes after a forced terminal close**: run `npm run dev:stop` (or `npm run dev:restart`), which terminates only this project's development processes and leaves unrelated processes untouched.
- **`EBUSY` from Vite on a Windows/OneDrive checkout**: a cloud-sync lock briefly held a watched CSS file. Restart the dev stack; if it recurs, pause syncing for `frontend/src` or move the checkout outside OneDrive.

## Scope notes

There are only two roles (`ORGANIZER` and `PARTICIPANT`); organizer signup is active immediately and there is no `/admin/*` or `/api/admin/*` surface. There is still no forgot-password flow, so that behavior was not invented. The unwired legacy components in `PlatformPages.jsx` and `AccountPages.jsx` are preserved for data compatibility; active routes use the newer pages, so the one remaining `window.confirm` lives only in that dead `Dashboard` export. Pixel-perfect comparison against an external screenshot is a manual review step. Long backend downtime beyond the reminder window is not replayed, because reminders are keyed to a 24-hour look-ahead rather than a durable outbox. Live Razorpay checkout, webhook and refund verification remains intentionally outstanding until sandbox keys and a public HTTPS webhook URL are supplied; no fake success path was added.
