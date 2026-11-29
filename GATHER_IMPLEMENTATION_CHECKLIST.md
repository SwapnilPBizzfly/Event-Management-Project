# EVENTORA implementation checklist

## Source of truth
- [x] Inspect the existing React/Vite, Express, Prisma, PostgreSQL, migration, and test structure.
- [x] Locate `Event_Registration_Platform_Complete_Project_Documentation.pdf` in Downloads.
- [ ] Extract the PDF text: the file exists, but this environment cannot parse PDF input. The supplied task brief was used as the functional specification.
- [x] Preserve existing uncommitted work and extend the current application.
- [x] Baseline verification: `npm test` (14/14) and `npm run build` both passed before changes.

## Existing functionality confirmed during audit
- [x] Auth, JWT, bcrypt hashing, role guards, public participant signup, seeded organizer.
- [x] Event create/update/cancel, event list filters, organizer event management, attendee list and attendance updates.
- [x] Registration with DB row locking, duplicate prevention, capacity, deadline and 24-hour cancellation cutoff.
- [x] PostgreSQL-backed dashboards for organizer and participant, history, feedback, global search, profile and theme preference.
- [x] Notification table and automatic triggers for new events, event updates/cancellations, registration, registration cancellation, subscription and due 24-hour reminders.
- [x] Background reminder job running on startup and every 60 seconds with deduplication.
- [x] Shared responsive dashboard shell, navbar, sidebar, auth context, toast context and light/dark theme.

## Completed gaps
- [x] Notification API: unread-count, mark-unread, single delete, bulk-read and bulk-delete endpoints.
- [x] Notification API: pagination, search, category/type/read/date filters and newest/oldest sorting.
- [x] Notification data: related registration id, `updated_at`, unread/type indexes and a unique reminder constraint.
- [x] Notification triggers: participant successful-registration and cancellation confirmations, organizer unsubscribe notice, participant attendance-update notice.
- [x] Notification triggers are preference-aware, deduplicated, and isolated from the primary event/registration transactions without suppressing distinct subscribe/unsubscribe actions.
- [x] Profile/settings: secure password-change endpoint and persisted notification preferences.
- [x] Full Notifications page: stats cards, All/Unread/Read tabs, search/category/date/sort filters, individual mark read/unread, delete, bulk select/read/delete, confirmation modal and pagination.
- [x] Shared UI library: DashboardHeader, StatCard, DataTable, Pagination, ConfirmationModal, EmptyState, LoadingState, ErrorState, SearchFilter, ThemeToggle and ToastNotification.
- [x] Shared notification components: NotificationBell, NotificationDropdown, NotificationItem, NotificationCard, NotificationFilters and NotificationCenter.
- [x] Reusable TopNavbar and GlobalSearch extracted from the previous inline navigation; Ctrl+K, outside-click and Escape handling preserved.
- [x] Role-aware Sidebar with Create Event, Notifications, Registrations and Profile links, bottom Settings/Logout, active states and collapse support.
- [x] Eventora branding applied to visible UI text, page metadata, README and shared components.
- [x] Organizer event edit now redirects to `/organizer/events/:id` inside the dashboard shell.
- [x] Shared client validators and per-field server-error mapping wired into login, registration, event create/edit, registration modal, profile, and password forms.
- [x] Server-side pagination wired into attendees, organizer events, organizer history, and participant registration lists.
- [x] Gather tokens applied to active CSS with light/dark theme support and reusable field/skeleton/modal/toast/empty/error primitives.
- [x] Past approved/published/completed event details remain publicly viewable; participant feedback can be submitted after an event ends.
- [x] New JWTs carry a password fingerprint; changing a password revokes earlier tokens, and public detail routes use optional authentication safely.
- [x] Destructive organizer event and participant registration cancellations now use the shared accessible `ConfirmationModal` instead of native `window.confirm`, with busy state and toast feedback.
- [x] Cleaned remaining mojibake in organizer dashboard/status labels (`”¢`, `”?`, lowercase "ended").
- [x] Toast queue hardened: duplicate suppression, per-tone durations, timer cleanup on unmount, max four visible toasts, and `role="alert"` for errors/warnings.
- [x] Route-level `React.lazy`/`Suspense` code splitting: public home and browse pages stay in the initial chunk; auth, dashboards, forms, settings, participants and organizer pages load on demand through a skeleton fallback.
- [x] Organizer dashboard analytics now derived from real registration timestamps and derived event statuses (six-month registration bars, status donut, top-events fill rates) with accessible SVG labels plus visually hidden data tables; no synthetic chart data.
- [x] Global search now offers role-aware quick-navigation results for pages in addition to server-backed events/registrations/history.
- [x] Global write rate limiter added for all state-changing API requests, with a high test-mode limit so integration suites are unaffected.
- [x] Frontend image pre-check now reads file headers via `Blob.arrayBuffer` to avoid a jsdom `FileReader` timing race while keeping server-side magic-byte validation authoritative.
- [x] Fixed profile-page horizontal overflow: the hidden file input inherited `.form-field input { width: 100% }`; `.sr-only` is now hardened and form selectors exclude it.
- [x] Fixed 429 responses during authenticated navigation: `/api/auth/me` session restoration now uses its own higher rate limit, separate from login/register.

## Eventora homepage redesign
- [x] Added reusable `PublicNavbar`, `MobileNavigation`, `HeroSection`, `HeroIllustration`, `FloatingBadge` and `SocialProof` components and reused the existing `ThemeToggle`.
- [x] Public navigation uses the specified dark navy `#17243A`, 94px desktop height, Eventora logo, Home/Browse Events/Log In/Get Started links, theme toggle and responsive hamburger.
- [x] Hero uses the specified purple palette, 790px desktop minimum height, exact copy, italic lavender `Connect.`, avatar social proof and CSS/SVG invitation illustration.
- [x] Illustration includes rings, invite card, badge, location label, dark label and italic tagline; all motion respects `prefers-reduced-motion`.
- [x] Added a shared `ThemeProvider` so public and authenticated pages use the same localStorage/API-backed theme state.
- [x] Authenticated users keep the dashboard navbar; public users get the new homepage navigation.
- [x] CTAs and nav links connect to real routes: `/`, `/events`, `/login`, `/register`, and role dashboards.
- [x] Added responsive breakpoints for tablet and mobile, keyboard focus styles, ARIA labels, outside-click/Escape hamburger handling and mojibake cleanup on the homepage.

## Files added or changed
- `backend/prisma/schema.prisma`: notification registration link, `updatedAt`, preference flags, indexes and relation.
- `backend/prisma/migrations/20261201000000_notification_center/migration.sql`: additive PostgreSQL migration.
- `backend/prisma/migrations/20261201010000_profile_photo/migration.sql`: additive optional `users.photoUrl` column; rewrote the file as UTF-8 without BOM so `prisma migrate deploy` can apply it.
- `backend/src/services/notificationService.js`: shared querying, ownership, filtering, pagination, stats and preference-aware trigger helper.
- `backend/src/controllers/notificationController.js`: notification endpoints.
- `backend/src/routes/platformRoutes.js`: mounted endpoints, password change, preferences and subscription/attendance triggers.
- `backend/src/controllers/eventController.js`: preference-aware subscriber and attendee notices; Eventora wording.
- `backend/src/controllers/registrationController.js`: organizer and participant notices on successful registration and cancellation.
- `backend/src/jobs/eventReminders.js`: preference-aware, deduplicated 24-hour reminders with registration linkage.
- `backend/tests/api.test.js`: five new integration tests.
- `frontend/components/common/ui.jsx`, `GlobalSearch.jsx`, `ProfileDropdown.jsx`: shared dashboard primitives.
- `frontend/components/notifications/*`: complete notification dropdown and notification center components.
- `frontend/layouts/TopNavbar.jsx`, `MainNavigation.jsx`, `DashboardLayout.jsx`, `frontend/components/common/Sidebar.jsx`: reusable shell.
- `frontend/pages/NotificationsPage.jsx`, `AccountSettings.jsx`, `OrganizerEventForm.jsx`: full notification page, settings and redirect fix.
- `frontend/services/notificationService.js`, `frontend/styles/notification-system.css`, `frontend/main.jsx`, `index.html`, `README.md`: client service, styles, branding and boot theme.
- `frontend/pages/HomePage.jsx`, `PlatformPages.jsx`, `ParticipantDashboard.jsx`, organizer/admin pages, `backend/prisma/seed-test-events.js`: branding cleanup.
- `frontend/context/ThemeContext.jsx`, `frontend/components/home/*`, `frontend/styles/homepage.css`, `frontend/layouts/MainNavigation.jsx`, `frontend/layouts/TopNavbar.jsx`, `frontend/App.jsx`, `frontend/main.jsx`: screenshot-matched public homepage and shared theming.
- `frontend/hooks/useHomeEvents.js`, `frontend/utils/eventPaths.js`, `frontend/components/home/FeaturedEvents.jsx`, `CategoryBrowser.jsx`, `UpcomingEvents.jsx`, `WhyGather.jsx`, `HowItWorks.jsx`, `BottomCta.jsx`: readable section decomposition, defensive API handling, role-aware links and correct loading/empty states.
- `frontend/components/home/HomeComponents.test.jsx`: component tests for hero copy, CTA routes, public nav, theme persistence and mobile menu.
- `frontend/src/pages/organizer/OrganizerPages.jsx`, `frontend/src/pages/participant/ParticipantDashboard.jsx`: confirmation modals and accessible destructive-action flows; mojibake cleanup.
- `frontend/src/context/ToastContext.jsx`, `frontend/src/context/ToastContext.test.jsx`: hardened toast queue and tests for alert role, dismissal and dedupe.
- `frontend/src/routes/AppRoutes.jsx`: route-level lazy imports and Suspense fallback.
- `frontend/src/components/dashboard/AnalyticsCharts.jsx`, `AnalyticsCharts.test.jsx`, `frontend/src/styles/components.css`: accessible real-data charts and responsive styles.
- `frontend/src/components/common/GlobalSearch.jsx`: role-aware quick page navigation alongside API results.
- `frontend/src/utils/validation.js`: robust `readFileHeader` using `Blob.arrayBuffer` with `FileReader` fallback.
- `backend/src/services/organizerService.js`, `backend/src/repositories/eventRepository.js`, `backend/tests/dashboard-analytics.test.js`, `backend/tests/api.test.js`: dashboard analytics derived from real registrations with unit and integration assertions.
- `backend/src/app.js`: global write rate limiter and separate session-restoration limit.
- `frontend/src/styles/components.css`: hardened `.sr-only` utility (profile overflow fix) plus chart styles.
- `vitest.config.mjs`: thread pool configured for stable Windows/OneDrive runs.
- Production pass: theme toggle race guard, accessible menu state/focus handling (public and authenticated), `pointerdown` outside dismissal, skip link, keyboard focus styles, font loading moved to `index.html`, global CSS collision cleanup, and mojibake cleanup across active public/dashboard pages.
- Tablet footer fix: matched `.page-shell > footer` negative margins to the 7% page padding in the `max-width: 900px` breakpoint, eliminating a 6px horizontal overflow on `/events` at 768px.
- Development environment: root-anchored `scripts/run.js` dispatcher, reliable in-project validation, root `.env` loading, absolute Vite root/envDir, secret-redacted API logs, port prechecks, and README command/troubleshooting documentation.

## Final hardening pass
- [x] Reusable `DateRangePicker` uses linked min/max date inputs, flags reversed ranges inline and clears both dates together; wired into `/events` alongside a live result count, search clear action and retryable error state.
- [x] `FileUpload` now exposes explicit Replace and Remove actions, a determinate ARIA progress bar driven by axios upload events, and optional byte-level image verification; the server remains the authoritative validator.
- [x] Added byte-signature helpers (`detectImageExtension`, `readFileHeader`, `validateImageContent`) so renamed or mislabeled files are rejected in the browser before upload, matching the backend magic-byte check.
- [x] Corrected the analytics test fixture boundary (May is outside a six-month window ending in November) and its CommonJS Vitest import.

## Verification
- [x] `npx prisma migrate deploy`: migration `20261201000000_notification_center` applied successfully.
- [x] `npm run db:generate`: Prisma client regenerated after stopping the API process that held the query engine.
- [x] `npx prisma migrate status`: database schema is up to date (8 migrations), including the repaired profile-photo migration and the additive ticketing/multi-seat migrations.
- [x] Live API probes: health, unread count, paginated list, category/status/sort/search/date filters all returned HTTP 200.
- [x] `npm test -- --run`: 86/86 tests pass across 14 files, including payment checkout, QR/ticket, webhook replay, ownership, currency/refund and refund-race regressions.
- [x] `npm run build`: Vite production build succeeds with route-level chunks for dashboards, forms, settings, notifications, checkout and tickets.
- [x] Earlier baseline: headless Chrome/CDP viewport check at 320/375/425/768/1024/1280/1440/1920px across `/`, `/events`, `/login`, `/register`, `/unauthorized`: 40/40 route-width checks passed with no horizontal overflow, console errors or exceptions.
- [x] Earlier baseline: authenticated browser sweep with read-only sessions: 51/51 checks passed across the then-active organizer and participant routes, with no overflow, 429s, console errors or exceptions.
- [x] Live route check: `/`, `/events`, `/login`, `/register` return HTTP 200; API health returns 200.
- [x] Visible product branding is Eventora across active frontend code, metadata and README; no mojibake remains in `frontend/`.
- [x] Earlier baseline: headless Chrome/CDP viewport check at 1920/1440/1024/768/425/375/320px: 91/91 route-width combinations passed with no horizontal overflow, console errors, warnings, or exceptions; correct desktop/tablet/mobile nav switching and compact single-column layouts.
- [x] Earlier baseline: full authenticated sweep at 320/375/425/768/1024/1280/1440/1920px across 19 then-active routes: 152/152 combinations passed with zero horizontal overflow, zero console errors and zero exceptions. Test JWTs were signed directly to avoid consuming the auth rate limit.
- [x] Development scripts verified from root, `backend/`, and `frontend/`: `npm install`, `npm run dev`, `npm run build`, `npm run start`, and `npm test` resolve the single root package correctly.
- [x] Live dev-stack check: backend and frontend start together, API health/events return 200, CORS allows `http://127.0.0.1:5174`, browser-to-API fetch succeeds, nodemon restarts on backend file changes, Vite reloads on frontend file changes, and Ctrl+C/tree termination frees both ports.
- [x] PostgreSQL connection verified with `SELECT 1`; `npx prisma validate`, `npx prisma generate` and `npx prisma migrate deploy` pass with 8 migrations and no pending changes.
- [x] `npm audit` reports 0 vulnerabilities; `npm run build` succeeds; 28 live browser routes render with 0 console errors/warnings/exceptions.
- [x] Final baseline viewport sweep ran against the production build via `vite preview` plus the non-watching API; the dev stack was restarted afterward and re-smoked.
- [x] Payment regression suite verifies signed QR issuance, one ticket per seat, idempotent checkout/webhook replay, retry of ignored webhooks, ownership checks, legacy paid-event gating, currency/refund rejection and single gateway call under concurrent refund approvals.
- [x] Seat counts sum `order.quantity` so one multi-seat order holds and releases the correct number of seats; ticket check-in is conditionally claimed so simultaneous scans cannot both succeed.

## Constraints honored
- [x] Exactly two roles, `ORGANIZER` and `PARTICIPANT`; organizer signup is active immediately and there is no `/api/admin` or `/admin/*` surface.
- [x] No plain-text passwords, no dummy dashboard data, no frontend-only business validation, no cross-user data access.
- [x] No simulated payments or fake success screens; paid confirmation requires HMAC verification plus an authoritative gateway payment read.
- [x] Deleting a notification only deletes the notification row; events and registrations are untouched.

## Remaining issues / notes
- PDF text and the attached screenshot could not be rendered by this model; verification is against the supplied written design brief plus measured DOM/geometry checks. Final pixel-level comparison still needs a human look at `http://127.0.0.1:5174/`.
- The legacy `Dashboard` export in `frontend/src/pages/auth/PlatformPages.jsx` still uses `window.confirm`; it is unwired (active routes use `ParticipantDashboard.jsx`) and was deliberately left unchanged to avoid touching preserved legacy work.
- Prisma reports a deprecated `package.json#prisma` configuration warning and an available major upgrade; neither affects runtime. Prisma 6 is deliberately retained.
- The query-engine file lock required stopping the dev server once during `prisma generate`; the dev server was restarted afterward. A later Vite `EBUSY` watcher error on OneDrive also required a dev restart; the stack was restarted and verified again.
- Reminders catch up on startup and every minute, but a long outage beyond the 24-hour reminder window is not replayed. Re-registration history is preserved in `admin_activity_logs` because the `registrations` table keeps one row per event/participant pair.
- Live Razorpay sandbox checkout, webhook and refund verification remains outstanding until `RAZORPAY_*` keys and a public HTTPS webhook URL are supplied; the tests stub only provider calls and never fake success in application code.
- SMTP is optional and not configured locally; confirmation messages remain in the durable `email_outbox`, while in-app notifications are always written.
- All changes remain uncommitted; pre-existing uncommitted work and untracked files were preserved.
