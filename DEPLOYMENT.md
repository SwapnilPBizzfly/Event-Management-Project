# Eventora deployment guide

Frontend on **Vercel**, backend on **Render**, PostgreSQL on **Neon**.

```text
Browser ──HTTPS──> Vercel (Vite SPA, root dist/)
              └──HTTPS──> Render (Express API, /api/*) ──> Neon Postgres
```

Deploy in this order: **Neon → GitHub push → Render → Vercel → update Render `CLIENT_URL` → Razorpay webhook.**

The repository contains three platform config files:

- `frontend/vercel.json` — **recommended** for a Vercel project whose Root Directory is `frontend`. It builds Vite directly (no monorepo launcher), publishes `frontend/dist`, and rewrites SPA routes to `index.html`.
- `vercel.json` — alternative for a Vercel project whose Root Directory is the repository root. It runs `npm run build` and publishes the root `dist/`.
- `render.yaml` — Render creates one Node web service, generates the Prisma client, applies migrations, and starts the API.

---

## 0. Push the config to GitHub

The repo is connected to `https://github.com/SwapnilPBizzfly/Event-Management-Project.git` on `main`. Review your work before committing, because local edits may exist:

```powershell
git status
git add vercel.json render.yaml DEPLOYMENT.md README.md .env.example backend/.env.example frontend/.env.example backend/src/app.js
git commit -m "Add Vercel, Render, and Neon deployment configuration"
git push origin main
```

Do **not** add the real `.env` file — it is gitignored and contains local secrets.

---

## 1. Neon (PostgreSQL)

1. Go to <https://console.neon.tech> and sign in.
2. Click **New Project**. Name it `eventora`. Choose a region close to your Render service (the blueprint uses `oregon`; `aws-us-east-2`/Ohio or `aws-us-east-1` are also common). Leave the default database/role names.
3. Open the project → **Connection Details** (or **Connect**) and make sure you are viewing the default branch (`production` or `main`).
4. Copy **two** connection strings:
   - **Pooled connection** (hostname contains `-pooler`) → use as `DATABASE_URL`. It should end with `?sslmode=require` (sometimes with `&channel_binding=require`).
   - **Direct connection** (hostname has no `-pooler`) → use as `DIRECT_URL`. Prisma Migrate needs this one; the pooled URL can leave advisory locks behind.
5. Do **not** create tables manually. The Render build applies all checked-in migrations with `prisma migrate deploy`.

> Tip: Neon's free compute scales to zero when idle, so the first request after inactivity can take a few seconds.

---

## 2. Render (backend)

### Option A — Blueprint (recommended)

1. Go to <https://dashboard.render.com> → **New +** → **Blueprint**.
2. Connect the same GitHub repository and select branch `main`.
3. Give the blueprint a name (for example `eventora`) and click **Create Resources**. Render will show prompts for the `sync: false` values:
   - `DATABASE_URL` — Neon **pooled** connection string.
   - `DIRECT_URL` — Neon **direct** connection string.
   - `CLIENT_URL` — the exact Vercel origin, e.g. `https://event-management-project.vercel.app`. If you have not deployed Vercel yet, use a placeholder like `https://eventora-frontend.vercel.app` and correct it in step 3.
   - `PUBLIC_API_URL` — the **actual** Render service origin. For this deployment use `https://event-management-project-c74n.onrender.com` (the `eventora-api.onrender.com` value only applies if you create the service from the Blueprint with that exact name). A wrong value here makes event images load from the wrong host and return 404.
4. Wait for the first deploy. The blueprint runs:
   ```text
   build: npm install --include=dev && npm run prisma:generate && DATABASE_URL="$DIRECT_URL" npm run prisma:deploy
   start: node backend/src/server.js
   health: /api/health
   ```
5. Open `https://eventora-api.onrender.com/api/health` — you should see:
   ```json
   { "success": true, "status": "ok" }
   ```
6. Check the **Logs** tab if the build fails. Common causes: an empty `DIRECT_URL`, a wrong password, or the variables were not marked available during build.

`JWT_SECRET` and `TWO_FACTOR_ENCRYPTION_KEY` are generated automatically by the blueprint. If you create the service manually instead, generate your own 48-byte hex secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Option B — Manual web service

If you prefer not to use a blueprint: **New + → Web Service → Connect the repo**, then set:

| Setting | Value |
| --- | --- |
| Root Directory | repo root (leave blank) |
| Runtime / Plan | Node / Free (or paid for always-on) |
| Build Command | `npm install --include=dev && npm run prisma:generate && DATABASE_URL="$DIRECT_URL" npm run prisma:deploy` |
| Start Command | `node backend/src/server.js` |
| Health Check Path | `/api/health` |

Add the environment variables from the table in section 5. Make sure `DATABASE_URL`, `DIRECT_URL`, `CLIENT_URL` and `PUBLIC_API_URL` are marked **available during build and runtime**.

> The default `npm install` build command is **not** enough — it installs packages but never applies migrations. The API then starts successfully and fails on its first request with `The table public.users does not exist`. If you created the service with the defaults, set the Build Command above and trigger a new deploy, or run the migrations once manually (see Troubleshooting).

### Render notes

- Keep **one instance**. Reminder and payment/email jobs run inside the API process; multiple instances would run them more than once.
- The free plan sleeps after inactivity. The first request wakes it; upgrade the plan if you need always-on.
- Uploaded images are written to the local filesystem, which is **ephemeral** on Render. See section 7 for persistence options.

---

## 3. Vercel (frontend)

1. Go to <https://vercel.com/new> → **Add New… → Project** → import the same GitHub repository.
2. **Root Directory:** set it to `frontend` (this is what Vercel auto-detects for this Vite app). `frontend/vercel.json` then supplies the whole build. If you instead set Root Directory to the repository root, root `vercel.json` is used; both setups are supported.
3. Framework preset **Vite** is fine. The `frontend/vercel.json` overrides are:
   - Install: `npm install --include=dev`
   - Build: `npx vite build --config vite.config.js --outDir dist`
   - Output: `dist` (inside `frontend/`)
   - Rewrite: all unknown paths → `index.html`

   If a previous attempt left a Build Command override such as `npm run build` in the dashboard, clear it (or let `frontend/vercel.json` take precedence). Running `npm run build` **inside `frontend/`** launches `../scripts/run.js`, which needs the root-only `dotenv` dependency and fails on Vercel. The direct Vite command avoids that entirely — no root launcher is needed.
4. Add the environment variable:
   | Name | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://eventora-api.onrender.com/api` |

   Include `/api` and no trailing slash. Add it for **Production** (and **Preview** if you want previews to talk to the API). Vite bakes this value into the bundle at build time, so redeploy after changing it.
5. Click **Deploy**. Your site will be at `https://<project>.vercel.app`.
6. Copy that exact origin and go back to **Render → eventora-api → Environment**, edit `CLIENT_URL` to `https://<project>.vercel.app`, save, and redeploy. This is required or the browser will block API calls (CORS).
7. Confirm deep links work: open `https://<project>.vercel.app/events/<some-id>` directly and refresh. The `vercel.json` rewrite sends unknown paths to `index.html` for React Router.

---

## 4. Razorpay webhook (if you use online payments)

1. In Render → **Environment**, add:
   - `RAZORPAY_KEY_ID` — sandbox/live key ID.
   - `RAZORPAY_KEY_SECRET` — matching secret (server-side only).
   - `RAZORPAY_WEBHOOK_SECRET` — a secret you choose yourself.
2. In the Razorpay Dashboard → **Settings → Webhooks → Add Webhook**:
   - URL: `https://eventora-api.onrender.com/api/payments/webhook`
   - Secret: the **same** value as `RAZORPAY_WEBHOOK_SECRET`.
   - Events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`.
3. Use **Send test webhook** to verify a 200 response. The webhook is exempt from the global rate limiter and verifies the raw-body HMAC signature.
4. Redeploy Render after changing env vars.

---

## 5. Environment variable reference

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Render | Yes | Neon **pooled** Postgres URL used by Prisma Client. |
| `DIRECT_URL` | Render build | Yes | Neon **direct** Postgres URL, used only by `prisma migrate deploy`. |
| `JWT_SECRET` | Render | Yes | 32+ characters; generated by the blueprint. |
| `TWO_FACTOR_ENCRYPTION_KEY` | Render | No | Optional independent 2FA encryption key; derived from `JWT_SECRET` if absent. |
| `CLIENT_URL` | Render | Yes | Exact Vercel origin. Comma-separate multiple origins (e.g. production + a preview URL). |
| `PUBLIC_API_URL` | Render | No | Actual Render service origin for absolute asset URLs; must match the deployed hostname. |
| `NODE_ENV` | Render | Yes | Set to `production` by the blueprint. |
| `UPLOAD_DIR` | Render | No | Defaults to `backend/uploads`; set explicitly so a paid disk can be mounted there. |
| `VITE_API_URL` | Vercel | Yes | Render API base URL **including `/api`**. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Render | Payments only | Gateway credentials and webhook signature secret. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASSWORD` / `MAIL_FROM` | Render | Email only | Optional SMTP delivery for the database-backed email outbox. |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Render (shell only) | No | Optional organizer seeding. Password must be 12+ chars. |
| `ALLOW_DEMO_DATA` | Render (shell only) | No | `true` only if you want sample events seeded in production. |

Never put `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_PASSWORD`, `JWT_SECRET`, or database URLs in `VITE_*` variables — those are public in the browser bundle.

### First organizer account

The easiest path is the app's own **Register organizer** page: organizer signup is active immediately. To seed a known account instead, set `ADMIN_*` in Render's environment and use **Shell** (or run locally with the production `DATABASE_URL`):

```powershell
node backend/prisma/seed.js
```

Production deliberately skips sample events unless `ALLOW_DEMO_DATA=true`.

---

## 6. Verification checklist

- [ ] `https://eventora-api.onrender.com/api/health` returns `{"success":true,"status":"ok"}`.
- [ ] Vercel home page loads and a deep link such as `/events/<id>` refreshes without a 404.
- [ ] Browser DevTools → Network shows API calls to `https://eventora-api.onrender.com/api/...`, never `localhost`.
- [ ] Register/login works with no CORS errors in the console.
- [ ] Neon dashboard shows the applied migration history (`_prisma_migrations` table).
- [ ] Razorpay test webhook returns 200 (if payments are enabled).

---

## 7. Upload persistence and other caveats

- **Images:** Render's filesystem is ephemeral on the free plan, so profile photos, organization logos, and event covers stored under `UPLOAD_DIR` disappear on redeploy/restart. For persistence, upgrade to a paid web service, add a disk mounted at `/opt/render/project/src/backend/uploads`, and keep `UPLOAD_DIR` set to that path. Moving uploads to object storage would require code changes.
- **Bundled sample images:** the existing event covers and profile photos under `backend/uploads/` are force-added to git so they are present in each Render build. New files uploaded at runtime keep the normal `.gitignore` behaviour and are not committed automatically.
- **Vercel preview URLs:** CORS only allows the origins listed in `CLIENT_URL`. Add preview origins to the same comma-separated value (or use your own domain) if you need previews to call the API.
- **Cold starts:** a sleeping free Render service can delay the first API call by several seconds; the frontend timeout is 15 seconds.
- **Custom domains:** after adding domains, update `CLIENT_URL` on Render, `PUBLIC_API_URL` on Render to the new origin, and `VITE_API_URL` on Vercel, then redeploy both.

---

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `The table public.users does not exist` (or `refunds`/`events`) | Migrations never ran against the database the API is using. In Render, set Build Command to `npm install --include=dev && npm run prisma:generate && DATABASE_URL="$DIRECT_URL" npm run prisma:deploy` and redeploy. For an immediate one-off fix, run `DATABASE_URL="$DIRECT_URL" npm run prisma:deploy` in Render Shell or locally with the Neon **direct** URL. Also confirm `DATABASE_URL` and `DIRECT_URL` point to the same Neon branch and database (compare hostname and `/dbname`, with `-pooler` only on the pooled one). |
| `Internal server error` in the browser | `VITE_API_URL` is missing/wrong. Set it to `https://<render-service>/api` and redeploy Vercel. |
| Frontend still calls `localhost:8080` | The Vite build baked in the fallback. Confirm the Vercel env var, then redeploy. |
| CORS error in console | `CLIENT_URL` must be the exact Vercel origin (scheme + host, no trailing slash). Edit it and redeploy Render. |
| Event images show placeholders / `404` on `/uploads/...` | Open the API response and inspect `imageUrl`. If it points to a different Render hostname, `PUBLIC_API_URL` is wrong — set it to the actual deployed service origin and redeploy. Also confirm the file exists at `<origin>/uploads/events/<filename>`. |
| Deep link 404 on Vercel | Make sure the `vercel.json` matching your Root Directory is deployed (`frontend/vercel.json` for Root Directory `frontend`, root `vercel.json` for repo root). |
| `Cannot find module 'dotenv'` on Vercel | The build ran the frontend workspace script (`node ../scripts/run.js build`). Use Root Directory `frontend` with `frontend/vercel.json`, whose direct Vite command does not load the root launcher. Adding `dotenv` to root `dependencies` is not required for this fix. |
| Prisma `P1001` / connection failed | Check the pooled `DATABASE_URL`; Neon allows external connections by default. |
| Migration times out on advisory lock | The build must run migrations with `DATABASE_URL="$DIRECT_URL"`. Do not migrate through the pooler. |
| `Cannot find module 'vite'` / prisma CLI missing | Keep `npm install --include=dev` in the build/install commands; these tools are devDependencies. |
| `429 Too many requests` | The app trusts Render's proxy hop and rate-limits per client IP; check for a shared corporate/proxy IP. |
| API works but jobs do not run while idle | Free Render services sleep. Upgrade the plan for always-on background jobs. |

Local development is unchanged: the root `.env` still drives `npm run dev`, and Vite still reads the root `.env` through `envDir`.
