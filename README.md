# Capital Bridge HRM (CB HRM)

Employee self-service, IST night-shift attendance tracking, unlimited break recording, Financial Year (`Apr 1 – Mar 31`) leave management, admin regularization, and one-click SSO/SLO integration with Capital Bridge CRM.

## Tech Stack

- **Framework:** Next.js 16 (App Router, `output: 'standalone'`), TypeScript, React 19
- **Database & ORM:** PostgreSQL (shared `cb_crm` instance), Prisma ORM (`hrm_*` native models + read-only CRM identity models)
- **Authentication:** NextAuth.js v5 (credentials against CRM `users`) + HMAC-SHA256 60s JWT SSO bridge & federated SLO
- **UI & Styling:** Tailwind CSS v4, Lucide icons, Lenis smooth scroll
- **Testing:** Vitest + React Testing Library

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (and `.env.test.example` to `.env.test`) and match `DATABASE_URL` and `SHARED_SSO_SECRET` with `cb_crm`.
3. Ensure PostgreSQL is running on port `5432` (via `cb_crm` or `docker compose up -d`).
4. Generate Prisma client, deploy HRM migrations, and seed master shifts/leave types:
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
5. Start the HRM dev server on port `3001`:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Run Next.js development server on `http://localhost:3001`
- `npm run start` — Start production server on `${PORT:-3001}`
- `npm run lint` — Run ESLint static checks
- `npm run typecheck` — Run TypeScript compiler check (`tsc --noEmit`)
- `npm run db:verify-migrations` — Verify all HRM migrations only target `hrm_*` tables and HRM enums
- `npm run db:migrate` — Verify migration isolation and run `prisma migrate deploy`
- `npm run db:seed` — Seed master shifts & `PAID` leave type (skips dev user seeding when `NODE_ENV=production`)
- `npm run test:run` — Run full Vitest suite once
- `npm run build` — Build production Next.js bundle

## CI/CD & Production Deployment

GitHub Actions (`.github/workflows/deploy-railway.yml`) runs individual quality gates (`lint`, `typecheck`, `db:verify-migrations`, CI Postgres bootstrap + `prisma migrate deploy` + `db:seed`, `test:run`, and `build`) on every push/PR to `main`, and deploys pushes to `main` exclusively to Railway service `"cb_hrm"`.

See [CONTEXT/deployment_guide.md](./CONTEXT/deployment_guide.md) for the complete Railway setup and variable synchronization contract.

