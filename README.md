# AptKeep: Apartment Fund Management

Multi-apartment (multi-tenant) web app for managing an apartment complex's common maintenance fund:
record owners' payments, log paid common expenses, split them between houses with the settlement engine,
and give every resident a transparent ledger.

**Stack:** FastAPI · SQLAlchemy 2 (async) · Alembic · PostgreSQL (SQLite for dev) · React 19 · TypeScript · Vite · Tailwind

---

## Roles and access

There is **no public sign-up**. Every account is created by the role above it, receives a temporary password,
and **must set its own password at first sign-in**.

| Role | Created by | Can do |
|---|---|---|
| **Super Admin** | `seed.py` (once) | Create/suspend/delete apartments and their admins; open any apartment to manage it |
| **Apartment Admin** | Super Admin | Everything inside one apartment: users, houses, contributions, expenses, settlements, reversals, notices, audit log |
| **Treasurer** | Apartment Admin | Record contributions and expenses, edit unsettled expenses, run settlements. Cannot manage users/houses or reverse anything |
| **Viewer** (committee member / auditor) | Apartment Admin | Read-only view of the whole apartment: all houses, ledgers, expenses, reports |
| **House Owner** | Apartment Admin | Read-only, own house only: balance, statement, own payments, plus common expenses and notices |

Permissions are defined in one place, `backend/app/core/permissions.py`, and enforced on every endpoint.
The frontend only hides what a role can't use.

Security features:
- bcrypt password hashing and a password policy (8+ characters, with a letter and a number)
- Login throttling: 5 failed attempts lock that email + IP for 5 minutes
- 12-hour JWT sessions; deactivated users and suspended apartments are blocked immediately
- Strict apartment isolation (a user can never read another apartment's data)
- Audit log of sign-ins, user management and every financial action

## Money rules

- Amounts are stored as `NUMERIC(12,2)` and calculated with `Decimal`, so no floating-point drift.
- **Settlement:** all unsettled expenses are divided equally among *active* houses. Leftover cents go one each
  to the first houses, so the debits always add up to exactly the total (100.00 / 3 → 33.34 + 33.33 + 33.33).
- **Reversing a settlement** refunds exactly the houses that were charged, by exactly what they were charged,
  even if houses were added or deactivated since.
- **Contributions are never deleted.** A reversal adds an offsetting ledger debit and keeps the original.
- Settled expenses are locked; only unsettled expenses can be edited or deleted.
- A house's balance is always the sum of its ledger entries (positive = in credit, negative = due).
  Ledger writes take a per-house row lock on PostgreSQL.

---

## Quick start (local development)

Requirements: Python 3.11+, Node 20+.

```bash
# Backend
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements-dev.txt
cp .env.example .env                 # optional for dev; set SECRET_KEY to keep sessions across restarts
./venv/bin/python seed.py --demo     # runs migrations, creates the super admin + a demo apartment
./venv/bin/uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev                          # http://localhost:3000 (proxies /api and /uploads to :8000)
```

Or run both with `./start_app.sh`.

`seed.py` prints the super admin's temporary password the first time (or uses `SUPERADMIN_PASSWORD`).
Demo accounts created by `--demo` all use the password `Demo@1234`:
`admin@`, `treasurer@`, `viewer@`, `owner101@`, `owner102@` **`emerald.example`**.

| Command | What it does |
|---|---|
| `python seed.py` | Apply migrations; create the super admin if none exists. Safe to re-run |
| `python seed.py --demo` | …and add the demo apartment |
| `python seed.py --reset --demo` | **Delete all data**, then start fresh (refused when `ENVIRONMENT=production`) |

> Upgrading from the earlier version? Its `apt_keep.db` has no migration history, so `seed.py` will ask you
> to run `python seed.py --reset --demo` once.

## Deploy: Render + Supabase (recommended)

One Render web service runs the API **and** serves the built website (root `Dockerfile`), so the whole
site is one URL. The data lives in a Supabase Postgres database. Uploaded receipts are stored in the
database too, because Render's disk is wiped on every deploy.

1. **Supabase → database password.** Project → *Project Settings → Database → Reset database password*.
   Use letters and digits only, so it needs no URL-encoding.
2. **Supabase → connection string.** Project → *Connect* → copy the **Session pooler** string
   (`postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-…-ap-south-1.pooler.supabase.com:5432/postgres`)
   and put your password in it. Use the *pooler* string: Render cannot reach the direct
   `db.<ref>.supabase.co` address, which is IPv6-only.
3. **Render.** *New → Blueprint* → choose this GitHub repo. Render reads `render.yaml` and asks for:
   - `DATABASE_URL`: the string from step 2 (the app adds `ssl=require` and the async driver itself)
   - `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD`: your first login. You must change it at first login.

   `SECRET_KEY` is generated by Render. Every push to the branch redeploys.
4. Open `https://<service>.onrender.com`, sign in as the super admin, then create your apartment.

On each start the app runs migrations, makes sure a super admin exists, and turns on row level security
for every table while revoking the `anon`/`authenticated` roles. That closes Supabase's public Data API,
which this app never uses, while the app's own connection is unaffected.

Free tiers: a Render free service sleeps after 15 idle minutes (the first visit then takes about a minute),
and Supabase pauses a free project after a week without activity (resume it from the dashboard).
Supabase backs up the database daily on paid plans. On the free plan, export a backup now and then
(*Database → Backups*, or `pg_dump`).

## Production on your own server (Docker)

```bash
cp .env.example .env      # set POSTGRES_PASSWORD, SECRET_KEY, CORS_ORIGINS, SUPERADMIN_*
docker compose up -d --build
docker compose logs backend | grep -A2 "super admin"   # temporary password if SUPERADMIN_PASSWORD was empty
```

The app is served at `http://localhost:${APP_PORT:-3000}`. nginx serves the built frontend and proxies `/api`
to the backend. On start, the backend applies migrations and makes sure a super admin exists.
Put HTTPS (e.g. Caddy, Traefik or a cloud load balancer) in front for real deployments.

Back up the `postgres_data` volume (receipts are stored in the database).

## Tests and checks

```bash
cd backend && ./venv/bin/python -m pytest          # 37 API tests: auth, RBAC per role, tenant isolation, money, receipts
cd frontend && npx tsc -b && npx oxlint            # type-check + lint
```

## Database migrations

```bash
cd backend
./venv/bin/alembic revision --autogenerate -m "describe change"   # after editing models
./venv/bin/alembic upgrade head
```

## Project layout

```
backend/
  app/core/        config, security, permissions (role → permission map), money (Decimal helpers), deps
  app/models/      SQLAlchemy models
  app/schemas/     Pydantic request/response models
  app/services/    ledger, settlement, reports, users, audit
  app/api/v1/      routers: auth, users, super-admin, apartments, houses, owners,
                   contributions, expenses, categories, settlements, ledger, notices, reports, uploads
  migrations/      Alembic
  tests/           pytest suite
  seed.py          migrations + initial super admin (+ demo data)
frontend/src/
  lib/permissions.ts   role labels, routing helpers
  context/             auth (permissions, forced password change) and theme
  pages/               superadmin / admin (staff) / owner / auth
  components/          layout, UI kit, receipt upload, credential notice
```

## API

Interactive docs at `http://localhost:8000/docs` in development (turned off when `ENVIRONMENT=production`).
All endpoints are under `/api/v1`. Super admins choose the apartment they are working on with the
`X-Apartment-Context: <apartment_id>` header (the UI's "Manage" button sets it).

## Possible next steps

- Monthly maintenance dues per house with due dates and reminders (email/SMS/WhatsApp)
- Online payments (e.g. a UPI/payment-gateway integration) that record contributions automatically
- Sharing expenses by flat size or custom weights instead of equally
- Self-service "forgot password" by email (today an admin resets it)
- Shared login throttling store (Redis) when running several backend workers
