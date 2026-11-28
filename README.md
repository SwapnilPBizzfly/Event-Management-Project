# Gather — Event Registration Platform

A responsive event discovery and registration app built with React, Express, PostgreSQL, and Prisma. It supports participant accounts, organizer event management, attendee lists, and concurrency-safe capacity enforcement.

## Stack

- React, Vite, React Router, Axios, Tailwind CSS, Lucide icons
- Node.js, Express, JWT, bcryptjs, Zod, Helmet, rate limiting
- PostgreSQL and Prisma ORM
- Vitest, Supertest

## Frontend source

The Vite entry point remains `src/main.jsx`. React application code, styles, contexts, hooks, organizer pages, and API services live under `src/frontend/`; `main.jsx` imports the app and stylesheet from there. The existing combined package scripts remain the source of truth for installing and running both client and API, so there is no duplicate frontend package configuration.

## Prerequisites

- Node.js 20 or later and npm
- PostgreSQL 15 or later, running locally or hosted

PostgreSQL was present on the original development machine as a running PostgreSQL 19 Windows service. Make sure your local service is running before migration.

## Setup

```powershell
npm.cmd install
Copy-Item .env.example .env
```

Edit `.env` with your own PostgreSQL password and a random JWT secret. Do not commit `.env`. For example, generate a JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Create the database using your PostgreSQL administrator account:

```powershell
createdb -U postgres event_registration_db
```

Or in `psql`: `CREATE DATABASE event_registration_db;`. Prisma expects `DATABASE_URL` in the form `postgresql://postgres:YOUR_PASSWORD@localhost:5432/event_registration_db?schema=public`.

Provision the organizer securely by adding `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (minimum 12 characters) to your local `.env`. The seed script creates that administrator and three example upcoming events; it never creates an organizer through public signup.

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate -- --name init
npm.cmd run db:seed
```

## Run

Run the development stack from the project root only. The root guard rejects invocations from `backend/` or `src/` so multiple sessions are not accidentally started from different working folders.

```powershell
npm run dev
```

Frontend: http://127.0.0.1:5174 · API: http://localhost:8080 · Health: http://localhost:8080/api/health. Vite uses strict port 5174 and reports a clear error if another process owns it. Stop an existing project run with Ctrl+C in its terminal before starting another.

`dev:server` and `dev:client` remain available for individual debugging, but do not run them alongside `npm run dev`. Production frontend assets can be built with `npm run build`; set up a static host to serve `dist/` and configure `CLIENT_URL` / `VITE_API_URL` for deployment.

## Roles and accounts

- Public signup always creates a participant. Demo participant account: sign up from the app.
- Organizer login: the credentials you set in `ADMIN_EMAIL` / `ADMIN_PASSWORD` before running the seed command.
- Never use a real production password in the sample environment or source control.

## API

All endpoints return JSON shaped as `{ success, data?, message? }`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create participant account |
| POST | `/api/auth/login` | Public | Login and receive JWT |
| GET | `/api/auth/me` | Authenticated | Current account |
| GET | `/api/events?q=&location=&page=&limit=` | Public | Upcoming events and available seats |
| GET | `/api/events/:id` | Public | Event details |
| POST | `/api/events` | Organizer | Create event |
| PUT | `/api/events/:id` | Organizer | Update event |
| DELETE | `/api/events/:id` | Organizer | Delete event without active registrations |
| POST | `/api/registrations/:eventId` | Participant | Register, with event row lock |
| GET | `/api/registrations/my` | Participant | View own registrations |
| DELETE | `/api/registrations/:registrationId` | Participant | Cancel own registration |
| GET | `/api/events/:eventId/registrations` | Organizer | Active attendee list |
| GET | `/api/organizer/dashboard` | Organizer | Event, seat, activity, and registration summary |
| GET | `/api/health` | Public | Health check |

## Data and concurrency

Prisma models use UUID primary keys, unique email and event/participant pairs, indexes, and explicit delete behavior. Registration is performed in a PostgreSQL transaction after `SELECT ... FOR UPDATE` locks the event row. Capacity and duplicate status are checked under that lock. Re-registration changes the existing cancelled row back to `REGISTERED`; cancellation takes the same lock, freeing capacity safely. The initial SQL migration is checked in under `backend/prisma/migrations`.

## Tests

With a migrated test database configured in `.env`, run:

```powershell
npm.cmd test
```

The event list also accepts `startDate`, `endDate`, and `availableOnly=true` filters. Organizer dashboard data includes upcoming-event totals, active registration counts, available seats, and recent registration activity.

The integration suite exercises authentication, organizer authorization, event capacity edits, duplicate registration, cancellation ownership and seat release, reactivation, date/availability filtering, and two simultaneous requests for the final seat. Tests create and clean up their own uniquely named records in the configured database.
