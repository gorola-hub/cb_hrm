# Current State: Capital Bridge HRM — Implementation Plan

This document tracks implementation progress across engineering phases for **Capital Bridge HRM (CB HRM)**. It serves as the primary context restoration document for future development sessions.

All phase execution adheres to the **TDD Phase Format** specified in [TDD_INSTRUCTION_GUIDE.md](./TDD_INSTRUCTION_GUIDE.md) and references test cases from [test_scenarios.md](./test_scenarios.md).

---

## 1. Implementation Progress Summary

| Phase | Description | Status | Target Files |
|---|---|:---:|---|
| **Phase 0** | Repository Setup, Toolchain, Docker & Test Harness | **[x] COMPLETED** | `package.json`, `tsconfig.json`, `docker-compose.yml`, `vitest.config.ts`, `prisma/schema.prisma`, `src/app/api/health/route.ts` |
| **Phase 1** | Database Schema, HRM Migrations & Seed Harness | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`, `src/tests/db_connection.test.ts` |
| **Phase 2** | Authentication & Shared Session Management | **[x] COMPLETED** | `src/lib/auth.ts`, `src/service/auth.service.ts`, `src/app/api/auth/`, `src/components/auth/LoginForm.tsx` |
| **Phase 3** | IST Night-Shift Engine & Punch-In/Out Core | **[x] COMPLETED** | `src/repository/attendance.repository.ts`, `src/service/attendance.service.ts`, `src/app/api/attendance/` |
| **Phase 4** | Unlimited Break Engine & State Machine | **[x] COMPLETED** | `src/repository/break.repository.ts`, `src/service/break.service.ts`, `src/app/api/attendance/break/` |
| **Phase 5** | Employee Self-Service Dashboard & Calendar Grid | **[x] COMPLETED** | `src/components/attendance/LiveClock.tsx`, `src/components/attendance/PunchCard.tsx`, `src/components/attendance/AttendanceCalendar.tsx`, `src/app/(portal)/dashboard/page.tsx` |
| **Phase 6** | Single Sign-On (SSO) Bridge to CRM, Federated Single Sign-Out (SLO) & UI Parity | **[x] COMPLETED** | `src/service/sso.service.ts`, `src/app/api/auth/sso/token/route.ts`, `src/app/api/auth/slo/route.ts`, `src/components/providers/SessionSyncProvider.tsx`, `src/components/providers/LenisProvider.tsx`, `src/components/layout/Navbar.tsx`, `src/components/layout/UserAvatarDropdown.tsx` |
| **Phase 7** | Leave Management & Admin Approval Workflow | **[x] COMPLETED** | `src/repository/leave.repository.ts`, `src/service/leave.service.ts`, `src/app/api/leaves/`, `src/app/api/admin/leaves/`, `src/components/leaves/` |
| **Phase 7.5** | Dynamic Leave Types, Per-Employee Balances, Enum Hardening & Migration Safeguards *(Synced with CRM Phase 32)* | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/migrations/`, `scripts/verify-hrm-migrations.mjs`, `src/repository/leaveType.repository.ts`, `src/repository/leaveBalance.repository.ts`, `src/service/leaveType.service.ts`, `src/service/leaveBalance.service.ts`, `src/app/api/admin/leave-types/`, `src/app/api/admin/leave-balances/` |
| **Phase 8** | Admin Attendance Command Center & Regularization | **[x] COMPLETED** | `src/repository/adminAttendance.repository.ts`, `src/service/adminAttendance.service.ts`, `src/app/api/admin/attendance/`, `src/components/admin/LiveRosterTable.tsx`, `src/components/admin/AttendanceEditModal.tsx`, `src/app/(admin)/admin/attendance/page.tsx` |
| **Phase 9** | Shift Master & Employee Shift Assignment | **[x] COMPLETED** | `src/repository/shift.repository.ts`, `src/service/shift.service.ts`, `src/app/api/admin/shifts/`, `src/app/api/admin/shift-assignments/`, `src/components/admin/ShiftMasterManager.tsx`, `src/components/admin/ShiftAssignmentModal.tsx`, `src/app/(admin)/admin/shifts/page.tsx` |
| **Phase 9.5** | Monthly Paid Leave Accrual, 3-Month Probation Cutoff, Admin Carry-Forward Edit & Cross-Repo Docs | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/dateUtils.ts`, `src/service/leaveBalance.service.ts`, `src/service/leave.service.ts`, `src/components/leaves/` |
| **Phase 10** | Production Deployment (Railway) & CI/CD Pipeline | **[x] COMPLETED** | `.github/workflows/deploy-railway.yml`, `scripts/bootstrap-ci-crm-tables.mjs`, `README.md`, `CONTEXT/deployment_guide.md`, `src/app/api/health/route.ts`, `src/app/api/auth/slo/route.ts` |
| **Phase 11** | Admin Analytics Dashboard, Attendance Timeline, Dynamic Stale (`shiftEnd + 3h`), Operational Rollover & Regularization Requests | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/migrations/`, `scripts/verify-hrm-migrations.mjs`, `src/lib/`, `src/repository/`, `src/service/`, `src/app/api/`, `src/components/admin/`, `src/components/attendance/`, `src/components/layout/Navbar.tsx`, `src/app/(portal)/dashboard/page.tsx`, `src/app/(admin)/admin/regularizations/page.tsx` |
| **Phase 12** | CRM-Synced IP Restriction Enforcement, Admin Calendar Regularization, Separate Break Regularization & Field-Level Audit Ledger | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/migrations/`, `src/lib/ipUtils.ts`, `src/middleware.ts`, `src/app/ip-blocked/page.tsx`, `src/repository/breakRegularization.repository.ts`, `src/service/breakRegularization.service.ts`, `src/app/api/break-regularizations/`, `src/app/api/admin/break-regularizations/`, `src/app/api/admin/audit-logs/`, `src/components/admin/AdminBreakRegularizationTable.tsx`, `src/components/admin/AdminAuditLogTable.tsx`, `src/app/(admin)/admin/regularizations/page.tsx` |
| **Phase 13** | Leave Audit Ledger Pipeline, `actorId` Column Rename & CRM-Synced HRM RBAC Enforcement | **[x] COMPLETED** | `prisma/schema.prisma`, `prisma/migrations/`, `src/service/permission.service.ts`, `src/lib/apiHelpers.ts`, `src/repository/leave.repository.ts`, `src/service/leaveBalance.service.ts`, `src/app/api/users/me/permissions/route.ts`, `src/app/(admin)/admin/leaves/page.tsx`, `src/components/layout/Navbar.tsx` |
| **Phase 14** | Admin Dashboard Live Working/Present Metrics, Symmetric Tables, 3s Polling, Navbar Hamburger & Timeline Portal Tooltips | **[x] COMPLETED** | `src/service/adminAttendance.service.ts`, `src/components/admin/AdminDashboard.tsx`, `src/components/admin/LiveRosterTable.tsx`, `src/components/layout/Navbar.tsx`, `src/components/attendance/ShiftTimelineBar.tsx` |
| **Phase 15** | Total Shift Time (`grossMinutes`) Status Evaluation, Total-Time UI Alignment & One-Time Backfill Migration | **[x] COMPLETED** | `src/lib/dateUtils.ts`, `src/service/attendance.service.ts`, `src/service/adminAttendance.service.ts`, `src/repository/breakRegularization.repository.ts`, `src/components/admin/LiveRosterTable.tsx`, `src/components/admin/AdminDashboard.tsx`, `src/components/attendance/`, `prisma/migrations/20261211035000_backfill_status_from_gross_minutes/`, `src/tests/` |

---

## 2. Phase 0: Repository Setup, Toolchain, Docker & Test Harness (Full TDD Format)

#### Root Cause
Capital Bridge HRM requires a fresh, fully configured Next.js 16 development environment with TypeScript, Tailwind CSS, shadcn/ui components, Prisma ORM targeting the shared database, a Docker Compose setup for local development, and an automated Vitest testing framework before feature code is authored.

#### Target Files
- `package.json` — Core scripts (`dev`, `build`, `test`, `test:run`, `typecheck`, `lint`) and pinned dependencies
- `tsconfig.json` — Strict TypeScript path mapping (`@/*`)
- `next.config.ts` — Standalone build configuration
- `docker-compose.yml` — Local PostgreSQL container on port 5432
- `.env.example` & `.env.test.example` — Environment variable contracts
- `vitest.config.ts` & `src/tests/setup.ts` — Testing harness with mock environment
- `prisma/schema.prisma` — Authoritative schema matching [database_schema.md](./database_schema.md)
- `src/app/api/health/route.ts` & `src/tests/health.test.ts` — System health check route

---

### Phase 0 Checklist

#### Step 0.1: Package Configuration & Dependency Installation
- [x] Initialize `package.json` with scripts:
  - `"dev": "next dev -p 3001"` (Isolated port)
  - `"build": "next build"`
  - `"start": "next start -p 3001"`
  - `"test": "vitest"`
  - `"test:run": "vitest run"`
  - `"typecheck": "tsc --noEmit"`
  - `"lint": "next lint"`
  - `"db:generate": "prisma generate"`
  - `"db:migrate": "prisma migrate dev"`
  - `"db:seed": "tsx prisma/seed.ts"`
- [x] Install core dependencies: `next@16`, `react@19`, `react-dom@19`, `typescript`, `@prisma/client`, `prisma`, `next-auth@5`, `bcryptjs`, `date-fns`, `date-fns-tz`, `zod`, `lucide-react`, `tailwind-merge`, `clsx`.
- [x] Install dev dependencies: `vitest`, `@testing-library/react`, `jsdom`, `@vitejs/plugin-react`, `tsx`, `@types/bcryptjs`, `@types/node`, `@types/react`.

#### Step 0.2: Local Docker & Environment Configuration
- [x] Create `docker-compose.yml` for local PostgreSQL 16 on port `5432` with shared database name `cb_crm`.
- [x] Create `.env.example` specifying `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL=http://localhost:3001`, and `SHARED_SSO_SECRET`.
- [x] Create `.env.test.example` with isolated test database configuration.

#### Step 0.3: Vitest Harness Configuration (RED State)
- [x] Create `vitest.config.ts` with React plugin, `jsdom` environment, and alias resolution for `@/*`.
- [x] Create test setup file `src/tests/setup.ts`.
- [x] **RED Test:** Create `src/tests/health.test.ts` asserting:
  - `GET /api/health` returns status `200 OK`
  - Response body contains `{ status: "healthy", service: "cb_hrm", timestamp: expect.any(String) }`
- [x] Run `npm run test:run src/tests/health.test.ts` $\rightarrow$ **CONFIRM RED (File / route does not exist)**.

#### Step 0.4: Health Check Endpoint Implementation (GREEN State)
- [x] Implement `src/app/api/health/route.ts` returning the standard health JSON envelope.
- [x] Re-run `npm run test:run src/tests/health.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 0.5: Authoritative Prisma Schema Setup
- [x] Write `prisma/schema.prisma` with read-only CRM models (`User`, `Role`, `Designation`, `Permission`, `RolePermission`) and native `hrm_*` models.
- [x] Run `npx prisma generate` and verify Prisma client generation succeeds with 0 TypeScript errors.
- [x] Run full verification command: `npm run typecheck && npm run test:run` $\rightarrow$ All pass.

#### Phase 0 Verification Chain
Developer clones `cb_hrm` $\rightarrow$ Runs `npm install` $\rightarrow$ Copies `.env.example` to `.env` $\rightarrow$ Runs `docker compose up -d` $\rightarrow$ Runs `npx prisma generate` $\rightarrow$ Runs `npm run test:run` $\rightarrow$ Health test passes 100% $\rightarrow$ Runs `npm run dev` $\rightarrow$ Accesses `http://localhost:3001/api/health` in browser $\rightarrow$ Receives `{"status":"healthy","service":"cb_hrm"}` $\rightarrow$ ✅ Phase 0 Complete.

---

## 3. Phase 1: Database Schema, HRM Migrations & Seed Harness (Full TDD Format)

#### Root Cause
HRM needs to deploy its native database models (`hrm_shifts`, `hrm_employee_shifts`, `hrm_attendance_records`, `hrm_break_records`, `hrm_leave_requests`, `hrm_holidays`, `hrm_attendance_audit_logs`) to the shared PostgreSQL instance without altering or dropping existing CRM tables (`users`, `roles`, etc.). Additionally, master data (the 6 standard IST shifts) must be seeded idempotently, and relational queries between CRM's `users` and HRM's `hrm_*` models must be verified via automated integration tests.

#### Target Files
- `src/lib/prisma.ts` — Singleton PrismaClient instance
- `src/tests/db_connection.test.ts` — Database integration test verifying table existence, foreign key relations, and user-to-shift queries
- `prisma/migrations/` — Generated Prisma migration SQL strictly limited to `CREATE TABLE "hrm_*"` and associated indexes/enums
- `prisma/seed.ts` — Idempotent seeding script for master shifts (`SHIFT_1700` through `SHIFT_1930`) and fallback test users

---

### Phase 1 Checklist

#### Step 1.1: Singleton Prisma Client (`src/lib/prisma.ts`)
- [x] Create `src/lib/prisma.ts` exporting a global singleton instance of `PrismaClient` to prevent connection pool exhaustion during development.

#### Step 1.2: RED State Integration Test (`src/tests/db_connection.test.ts`)
- [x] Write integration test `src/tests/db_connection.test.ts`:
  - Test 1: Query `prisma.shift.findMany()` returning all 6 master shifts (`SHIFT_1700` through `SHIFT_1930`).
  - Test 2: Relational query verifying `prisma.user.findFirst({ include: { employeeShifts: true, attendanceRecords: true, role: true } })` executes cleanly without column mismatch.
  - Test 3: Verify CRM tables (`users`, `roles`, `permissions`) are readable without `systemRole` column errors.
- [x] Run `npm run test:run src/tests/db_connection.test.ts` $\rightarrow$ **CONFIRM RED** (Tables/shifts do not exist yet in database).

#### Step 1.3: Prisma Migration Generation & Deployment
- [x] Generate and deploy migration for HRM tables ensuring 100% adherence to the Prisma Migration Isolation Rule:
  - Generates ONLY `CREATE TABLE "hrm_*"` and enums (`ShiftCode`, `AttendanceStatus`, `LeaveType`, `LeaveStatus`).
  - Contains zero alterations or drops targeting CRM tables (`users`, `roles`, etc.).
- [x] Deploy migration to the shared database: `npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261124000000_init_hrm_tables/migration.sql` and record in `_prisma_migrations`.

#### Step 1.4: Resilient & Idempotent Seed Harness (`prisma/seed.ts`)
- [x] Implement `prisma/seed.ts`:
  - Upsert the 6 master shifts from `CONTEXT/project_data.md`:
    - `SHIFT_1700` (17:00 IST, duration 510m, grace 15m, label "17:00 - 01:30 IST")
    - `SHIFT_1730` (17:30 IST, duration 510m, grace 15m, label "17:30 - 02:00 IST")
    - `SHIFT_1800` (18:00 IST, duration 510m, grace 15m, label "18:00 - 02:30 IST")
    - `SHIFT_1830` (18:30 IST, duration 510m, grace 15m, label "18:30 - 03:00 IST")
    - `SHIFT_1900` (19:00 IST, duration 510m, grace 15m, label "19:00 - 03:30 IST")
    - `SHIFT_1930` (19:30 IST, duration 510m, grace 15m, label "19:30 - 04:00 IST")
  - If CRM `roles` or `users` don't exist (blank DB scenario), seed default roles (`ADMIN`, `BROKER`) and baseline test users (`admin@capitalbridgelogistics.com`, `broker@capitalbridgelogistics.com`). If they already exist, leave them untouched.
- [x] Execute `npm run db:seed`.

#### Step 1.5: GREEN State & Regression Verification
- [x] Run `npm run test:run src/tests/db_connection.test.ts` $\rightarrow$ **CONFIRM GREEN**.
- [x] Run full regression suite: `npm run typecheck && npm run test:run` $\rightarrow$ All pass.

#### Phase 1 Verification Chain
Developer runs `npm run db:migrate` $\rightarrow$ PostgreSQL creates `hrm_*` tables while preserving `users` $\rightarrow$ Developer runs `npm run db:seed` $\rightarrow$ 6 master shifts upserted $\rightarrow$ Developer runs `npm run test:run` $\rightarrow$ `src/tests/db_connection.test.ts` passes $\rightarrow$ Database contains active shifts and valid relational constraints between `users` and `hrm_*` $\rightarrow$ ✅ Phase 1 Complete.

---

## 4. Phase 2: Authentication & Shared Session Management (Full TDD Format)

#### Root Cause
Employees must authenticate in HRM using their CRM credentials verified via bcrypt against the shared PostgreSQL `users` table. Access must immediately be denied if an account is inactive (`isActive = false`) or password is invalid. User sessions must resolve their role via `user.role.code` and designation without querying a non-existent `systemRole` column.

#### Target Files
- `src/repository/auth.repository.ts` — User fetching with credentials, role, and designation
- `src/service/auth.service.ts` — Bcrypt verification, status check, and user normalization
- `src/lib/auth.ts` — NextAuth v5 session configuration and callbacks
- `src/app/api/auth/[...nextauth]/route.ts` — NextAuth route handler
- `src/app/api/auth/login/route.ts` — Dedicated authentication route returning standard error envelopes (`AUTH_INVALID_CREDENTIALS`, `AUTH_ACCOUNT_INACTIVE`)
- `src/components/auth/LoginForm.tsx` & `src/app/login/page.tsx` — Styled login form matching CB CRM aesthetic
- `src/tests/auth.test.ts` — Unit/integration tests covering `TS-AUTH-001`, `TS-AUTH-002`, `TS-AUTH-003`, `TS-AUTH-004`

---

### Phase 2 Checklist

#### Step 2.1: RED State Test Creation (`src/tests/auth.test.ts`)
- [x] Create `src/tests/auth.test.ts` implementing test cases:
  - `TS-AUTH-001`: Valid credentials for active user return success and populated profile with `role.code`.
  - `TS-AUTH-002`: Active credentials for inactive user (`isActive = false`) reject with `AUTH_ACCOUNT_INACTIVE`.
  - `TS-AUTH-003`: Invalid password rejects with `AUTH_INVALID_CREDENTIALS`.
  - `TS-AUTH-004`: Role and designation resolution succeeds with zero reference to `systemRole`.
- [x] Run `npm run test:run src/tests/auth.test.ts` $\rightarrow$ **CONFIRM RED** (Modules do not exist).

#### Step 2.2: Repository Layer Implementation (`src/repository/auth.repository.ts`)
- [x] Implement `findUserWithCredentials(email: string)` querying `users` table including `role` and `designation`.
- [x] Implement `findUserById(id: string)` for session verification.

#### Step 2.3: Service Layer Implementation (`src/service/auth.service.ts`) & GREEN State
- [x] Implement `verifyCredentials({ email, password })` in `src/service/auth.service.ts`:
  - Case-insensitive email normalization.
  - Verification of bcrypt password hash.
  - Rejection if `isActive === false` with code `AUTH_ACCOUNT_INACTIVE`.
  - Strip password hash before returning authenticated user payload.
- [x] Re-run `npm run test:run src/tests/auth.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 2.4: NextAuth & API Route Handlers
- [x] Configure `src/lib/auth.ts` with NextAuth v5 Credentials provider, jwt callback, and session callback populating `role` and `designation`.
- [x] Implement `src/app/api/auth/[...nextauth]/route.ts`.
- [x] Implement `src/app/api/auth/login/route.ts` accepting POST body, validating via Zod, and returning standard JSON response envelope.

#### Step 2.5: Login Page & UI Components (`src/components/auth/LoginForm.tsx`, `src/app/login/page.tsx`)
- [x] Build `LoginForm` component with email and password inputs, error alert display, and loading indicator.
- [x] Build `/login` page with CB CRM slate visual styling and Capital Bridge branding.

#### Step 2.6: Full Regression Run
- [x] Run `npm run typecheck && npm run test:run` $\rightarrow$ All pass.

#### Phase 2 Verification Chain
Broker navigates to `/login` $\rightarrow$ Enters `broker@capitalbridgelogistics.com` and `Broker123!` $\rightarrow$ Submits form $\rightarrow$ API verifies credentials and active status $\rightarrow$ Session established with `role: { code: "BROKER" }` $\rightarrow$ User redirected to `/dashboard` $\rightarrow$ Attempting login with deactivated user returns 403 with `"Your account is deactivated in the CRM. Please contact your administrator."` $\rightarrow$ ✅ Phase 2 Complete.

---

## 5. Phase 3: IST Night-Shift Engine & Punch-In/Out Core (Full TDD Format)

#### Root Cause
Capital Bridge operations run night shifts aligned with US freight brokerage trading hours (e.g., 19:00 to 03:30 IST). The system must anchor the shift's `workDate` permanently to the IST calendar date of first punch-in, allow punches up to 120 minutes early, tag tardiness beyond the 15-minute grace threshold, prevent duplicate punches for the same workDate, and evaluate net hours on punch-out against the status matrix ($\ge 7.5\text{h} \rightarrow \text{P}$, $5.0\text{–}7.5\text{h} \rightarrow \text{HD}$, $< 5.0\text{h} \rightarrow \text{A}$).

#### Target Files
- `src/lib/dateUtils.ts` — IST timezone conversion and shift threshold calculations
- `src/repository/attendance.repository.ts` — Attendance database operations
- `src/service/attendance.service.ts` — Punch-in/out business logic and status evaluation
- `src/app/api/attendance/punch-in/route.ts` — Route handler for punch-in
- `src/app/api/attendance/punch-out/route.ts` — Route handler for punch-out
- `src/app/api/attendance/today/route.ts` — Route handler for fetching current active shift state
- `src/tests/attendance.test.ts` — Service logic tests (`TS-ATT-001` .. `TS-ATT-004`, `TS-DATE-001`, `TS-CALC-001` .. `TS-CALC-003`)
- `src/tests/attendanceRoute.test.ts` — Route handler tests

---

### Phase 3 Checklist

#### Step 3.1: RED State Test Creation (`src/tests/attendance.test.ts`)
- [x] Create `src/tests/attendance.test.ts` asserting:
  - `TS-ATT-001`: On-time punch-in anchors `workDate` to current IST date, sets `isLate = false`, `lateMinutes = 0`, and `status = IN_PROGRESS`.
  - `TS-ATT-002`: Early punch-in up to 120 minutes before shift succeeds with `isLate = false`.
  - `TS-ATT-003`: Late punch-in beyond 15-minute grace marks `isLate = true` and records correct `lateMinutes`.
  - `TS-ATT-004`: Duplicate punch-in for user with active shift returns `ATT_ALREADY_PUNCHED_IN`.
  - `TS-DATE-001`: Cross-midnight shift retains original first punch-in IST date as `workDate`.
  - `TS-CALC-001`: Punch-out with $\ge 450$ net minutes evaluates to status `P`.
  - `TS-CALC-002`: Punch-out with $300\text{–}449$ net minutes evaluates to status `HD`.
  - `TS-CALC-003`: Punch-out with $< 300$ net minutes evaluates to status `A`.
- [x] Run `npm run test:run src/tests/attendance.test.ts` $\rightarrow$ **CONFIRM RED** (Modules do not exist).

#### Step 3.2: IST Time & Date Utility (`src/lib/dateUtils.ts`)
- [x] Implement `src/lib/dateUtils.ts`:
  - `getISTDate(date?: Date): Date` (Converts UTC to `Asia/Kolkata` time)
  - `getISTDateString(date?: Date): string` (Returns `"YYYY-MM-DD"` in IST)
  - `parseShiftTimeToIST(workDate: string, timeStr: string): Date`
  - `evaluateShiftTimeliness(punchInTime: Date, shiftStartTime: Date, graceMinutes: number, earlyLimitMinutes: number)`
  - `evaluateAttendanceStatus(netWorkMinutes: number): AttendanceStatus`

#### Step 3.3: Attendance Repository Layer (`src/repository/attendance.repository.ts`)
- [x] Implement pure database queries:
  - `findActiveAttendanceByUserId(userId: string)`
  - `findAttendanceByUserIdAndWorkDate(userId: string, workDate: string)`
  - `createAttendanceRecord(data: ...)`
  - `closeAttendanceRecord(recordId: string, punchOutTime: Date, grossMinutes: number, netWorkMinutes: number, status: AttendanceStatus)`
  - `getAssignedShiftForUser(userId: string)`

#### Step 3.4: Attendance Service Layer (`src/service/attendance.service.ts`) & GREEN State
- [x] Implement `punchIn(userId: string, punchTime?: Date)`
- [x] Implement `punchOut(userId: string, punchTime?: Date)`
- [x] Implement `getTodayShiftState(userId: string)`
- [x] Re-run `npm run test:run src/tests/attendance.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 3.5: API Route Handlers (`src/app/api/attendance/`)
- [x] Implement `POST /api/attendance/punch-in` with session verification.
- [x] Implement `POST /api/attendance/punch-out` with session verification.
- [x] Implement `GET /api/attendance/today` returning current attendance record or idle state.
- [x] Implement `src/tests/attendanceRoute.test.ts` verifying HTTP status codes and error payloads.

#### Step 3.6: Full Regression Run
- [x] Run `npm run typecheck && npm run test:run` $\rightarrow$ All pass.

#### Phase 3 Verification Chain
Broker punches in at 18:55 IST on assigned 19:00 shift $\rightarrow$ System inserts `hrm_attendance_records` with `workDate = "2026-11-24"`, `isLate = false` $\rightarrow$ Shift crosses midnight to 03:30 IST next day $\rightarrow$ Broker punches out $\rightarrow$ Gross minutes = 515, Break = 0, Net = 515 $\rightarrow$ Status evaluates to `P` $\rightarrow$ `workDate` remains `"2026-11-24"` with no record on 2026-11-25 $\rightarrow$ ✅ Phase 3 Complete.

---

## 6. Phase 4: Unlimited Break Engine & State Machine (Full TDD Format)

#### Root Cause
Freight brokerage night shifts require a flexible, unconstrained break model (BR-BRK-001) rather than rigid schedules. Employees must be able to start and stop unlimited breaks throughout their active shift. When resuming work, the individual break duration must be finalized and added to the parent shift's `totalBreakMinutes`. If an employee punches out while actively on break, the system must atomically auto-close the open break at the punch-out timestamp inside a database transaction to prevent orphaned open records (BR-BRK-002, TS-BRK-004).

#### Target Files
- `src/repository/break.repository.ts` — Break database operations and transactions
- `src/service/break.service.ts` — Break state machine and validation
- `src/service/attendance.service.ts` — Updated `punchOut` integrating atomic break auto-close
- `src/app/api/attendance/break/start/route.ts` — Route handler for `POST /api/attendance/break/start`
- `src/app/api/attendance/break/end/route.ts` — Route handler for `POST /api/attendance/break/end`
- `src/tests/break.test.ts` — Service layer and transactional tests (`TS-BRK-001` .. `TS-BRK-004`)
- `src/tests/breakRoute.test.ts` — API route handler tests

---

### Phase 4 Checklist

#### Step 4.1: RED State Test Creation (`src/tests/break.test.ts`)
- [x] Create `src/tests/break.test.ts` asserting:
  - `TS-BRK-001`: Starting break on active shift creates `BreakRecord` with `breakEnd = null` and state `ON_BREAK`.
  - `TS-BRK-001b`: Reject starting break if already on break (`BRK_ALREADY_ON_BREAK`).
  - `TS-BRK-001c`: Reject starting break if no active shift (`ATT_NO_ACTIVE_SHIFT`).
  - `TS-BRK-002`: Resuming work ends active break, computes `durationMinutes`, and increments parent `totalBreakMinutes`.
  - `TS-BRK-002b`: Reject resuming work if not on break (`BRK_NOT_ON_BREAK`).
  - `TS-BRK-003`: Unlimited consecutive breaks: taking 4 distinct breaks records 4 rows and cumulative `totalBreakMinutes`.
  - `TS-BRK-004`: Punch-out while on break auto-closes active break at punch-out timestamp in a transaction and finalizes net hours.
- [x] Run `npm run test:run src/tests/break.test.ts` $\rightarrow$ **CONFIRM RED** (Modules do not exist).

#### Step 4.2: Break Repository Layer (`src/repository/break.repository.ts`)
- [x] Implement Prisma operations:
  - `findActiveBreak(attendanceRecordId: string)`
  - `createBreak(attendanceRecordId: string, breakStart: Date)`
  - `closeBreakInTransaction(breakId: string, attendanceRecordId: string, breakEnd: Date, durationMinutes: number)`
  - `getBreaksForAttendance(attendanceRecordId: string)`

#### Step 4.3: Break Service Layer (`src/service/break.service.ts`) & GREEN State
- [x] Implement `startBreak(userId: string, breakTime?: Date)`
- [x] Implement `endBreak(userId: string, resumeTime?: Date)`
- [x] Implement `getCurrentBreakState(userId: string)`
- [x] Update `punchOut` in `src/service/attendance.service.ts` to detect and atomically auto-close any open break inside `prisma.$transaction`.
- [x] Re-run `npm run test:run src/tests/break.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 4.4: API Route Handlers (`src/app/api/attendance/break/`)
- [x] Implement `POST /api/attendance/break/start` with session guard.
- [x] Implement `POST /api/attendance/break/end` with session guard.
- [x] Implement `src/tests/breakRoute.test.ts` testing route error envelopes and success responses.

#### Step 4.5: Full Regression Run
- [x] Run `npm run typecheck && npm run test:run` $\rightarrow$ All pass.

#### Phase 4 Verification Chain
Broker punches in $\rightarrow$ State transitions to `WORKING` $\rightarrow$ Broker clicks [TAKE BREAK] $\rightarrow$ System creates open `BreakRecord` and state becomes `ON_BREAK` $\rightarrow$ Broker clicks [BACK FROM BREAK] after 20 mins $\rightarrow$ Break sealed with 20 mins duration, `totalBreakMinutes = 20` $\rightarrow$ Broker takes 2nd break and directly punches out $\rightarrow$ System executes Prisma transaction auto-closing 2nd break and calculating net shift hours $\rightarrow$ ✅ Phase 4 Complete.

---

## 7. Phase 5: Employee Self-Service Dashboard & Calendar Grid (Full TDD Format)

#### Root Cause
Employees require a centralized, real-time self-service portal to monitor their live IST shift timers, perform one-click shift actions (punch in, unlimited breaks, resume work, punch out) with instant optimistic UI feedback (NFR-UX-001, NFR-UX-002), and inspect their monthly attendance calendar with color-coded daily badges (`P`, `HD`, `A`, `LV`, `WO`, `L`) and itemized break audit trails (FR-ATT-001, FR-ATT-006, Rule BR-ATT-002).

#### Target Files
- `src/repository/attendance.repository.ts` — Query user monthly attendance records with associated shift and break details
- `src/service/attendance.service.ts` — Compute complete monthly calendar matrix, map weekends to `WO` (when no punch exists), evaluate monthly KPI aggregates (present, half-day, absent, leave, week-off, late count)
- `src/app/api/attendance/monthly/route.ts` — API endpoint `GET /api/attendance/monthly?month=YYYY-MM` with session verification and Zod validation
- `src/tests/monthlyAttendance.test.ts` — Service logic tests for monthly history generation and weekend status mapping
- `src/tests/monthlyAttendanceRoute.test.ts` — Route handler tests for `GET /api/attendance/monthly`
- `src/components/layout/Navbar.tsx` — Navigation header with user identity, role badge, live clock sync, and logout action
- `src/components/attendance/LiveClock.tsx` — Synchronized IST digital clock with drift compensation (<500ms) and tabular monospace font
- `src/components/attendance/PunchCard.tsx` — Dynamic interactive punch card handling FSM states (`IDLE`, `WORKING`, `ON_BREAK`, `COMPLETED`), action buttons, live timers, and optimistic transitions
- `src/components/attendance/DayDetailModal.tsx` — Modal displaying comprehensive day shift metrics, IST timestamps, gross/net working minutes, tardiness, and itemized break timeline
- `src/components/attendance/AttendanceCalendar.tsx` — Interactive monthly calendar grid with month navigation, status badges (`P`, `HD`, `A`, `LV`, `WO`, `L`), summary KPI statistics, and day click inspection
- `src/app/(portal)/layout.tsx` — Portal shell enforcing authentication and providing shared layout
- `src/app/(portal)/dashboard/page.tsx` — Unified self-service dashboard page assembling LiveClock, PunchCard, and AttendanceCalendar

---

### Phase 5 Checklist

#### Step 5.1: RED State Test Creation for Monthly Attendance Service (`src/tests/monthlyAttendance.test.ts`)
- [x] Create `src/tests/monthlyAttendance.test.ts`:
  - Test 1: Given a user with attendance records in a month, `getMonthlyAttendance(userId, '2026-11')` returns all days of the month with populated attendance data for punched days.
  - Test 2: Unworked Saturday and Sunday dates default to status `WO` (Week Off) per Rule BR-ATT-002.
  - Test 3: Past unworked weekdays without punch or approved leave default to `A` (Absent).
  - Test 4: Accurate aggregation of monthly KPI counters: total working days, `presentCount`, `halfDayCount`, `absentCount`, `leaveCount`, `weekOffCount`, `lateCount`, `totalNetHours`.
- [x] Run `npm run test:run src/tests/monthlyAttendance.test.ts` $\rightarrow$ **CONFIRM RED** (Function does not exist).

#### Step 5.2: Repository & Service Implementation for Monthly Attendance (`src/repository/attendance.repository.ts`, `src/service/attendance.service.ts`) & GREEN State
- [x] In `src/repository/attendance.repository.ts`, implement `findMonthlyAttendanceByUserId(userId: string, startWorkDate: string, endWorkDate: string)` fetching records with shifts and breaks ordered by `workDate`.
- [x] In `src/service/attendance.service.ts`, implement `getMonthlyAttendance(userId: string, yearMonth: string)`:
  - Generate full calendar day sequence for the requested month.
  - Match existing attendance records.
  - Assign `WO` for unworked weekends (Saturday/Sunday).
  - Calculate summary metrics (`presentCount`, `halfDayCount`, `absentCount`, `leaveCount`, `weekOffCount`, `lateCount`, `totalNetMinutes`).
- [x] Re-run `npm run test:run src/tests/monthlyAttendance.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 5.3: Monthly Attendance API Route Handler (`src/app/api/attendance/monthly/route.ts`)
- [x] Create `src/tests/monthlyAttendanceRoute.test.ts`:
  - Test 1: Unauthenticated request returns 401 Unauthorized.
  - Test 2: Invalid month format (e.g. `month=invalid`) returns 400 Bad Request.
  - Test 3: Authenticated request returns 200 OK with month records and summary metrics.
- [x] Run `npm run test:run src/tests/monthlyAttendanceRoute.test.ts` $\rightarrow$ **CONFIRM RED**.
- [x] Implement `GET /api/attendance/monthly` route handler with NextAuth session validation and query parameter validation (`yearMonth` regex `^\d{4}-\d{2}$`).
- [x] Re-run `npm run test:run src/tests/monthlyAttendanceRoute.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 5.4: LiveClock Component (`src/components/attendance/LiveClock.tsx`)
- [x] Build `LiveClock` component:
  - Synchronizes with server timestamp on mount to prevent client OS clock tampering (NFR-PERF-001, drift <500ms).
  - Displays IST time in 24-hour format with seconds (`HH:mm:ss IST`).
  - Displays IST day, date, and month (e.g., `Tuesday, 24 November 2026`).
  - Monospace tabular numeric styling (`tabular-nums font-mono`) to prevent layout jitter.

#### Step 5.5: Interactive PunchCard Component (`src/components/attendance/PunchCard.tsx`)
- [x] Build `PunchCard` component handling FSM states with optimistic updates (NFR-UX-001):
  - `IDLE`: Displays shift schedule, [PUNCH IN] primary button.
  - `WORKING`: Displays live shift elapsed timer, [TAKE BREAK] button, and [PUNCH OUT] button.
  - `ON_BREAK`: Displays active break timer, [BACK FROM BREAK] button, and [PUNCH OUT] button.
  - `COMPLETED`: Displays shift recap (Punch In, Punch Out, Total Break, Net Hours, Status Badge).
  - Integrates with `/api/attendance/today`, `/api/attendance/punch-in`, `/api/attendance/punch-out`, `/api/attendance/break/start`, `/api/attendance/break/end`.
  - Color-coded badges per Rule BR-ATT-002 (Emerald `P`, Amber `HD`, Rose `A`, Blue animated `IN_PROGRESS`).

#### Step 5.6: DayDetailModal & AttendanceCalendar Components (`src/components/attendance/DayDetailModal.tsx`, `src/components/attendance/AttendanceCalendar.tsx`)
- [x] Build `DayDetailModal` component:
  - Displays selected work date, assigned shift name, first punch in, last punch out in IST.
  - Displays gross duration, total break duration, net working duration.
  - Shows tardiness badge if `isLate = true` with `lateMinutes`.
  - Itemized timeline of all breaks taken (Break #, start, end, duration).
- [x] Build `AttendanceCalendar` component:
  - Header with month/year navigation (prev/next month).
  - KPI statistic cards (Present, Half Day, Absent, Leave, Week Off, Late).
  - 7-column calendar grid (Mon-Sun) displaying day numbers, status badges (`P`, `HD`, `A`, `LV`, `WO`, `L`).
  - Clickable day cards opening `DayDetailModal`.

#### Step 5.7: Portal Layout, Navbar & Dashboard Page (`src/components/layout/Navbar.tsx`, `src/app/(portal)/layout.tsx`, `src/app/(portal)/dashboard/page.tsx`)
- [x] Implement `src/components/layout/Navbar.tsx`:
  - Capital Bridge logo & branding.
  - User name, role badge (`user.role.code`), designation.
  - Sign Out button calling NextAuth `signOut()`.
- [x] Implement `src/app/(portal)/layout.tsx`:
  - Session verification; redirects unauthenticated users to `/login`.
  - Renders Navbar and responsive container.
- [x] Implement `src/app/(portal)/dashboard/page.tsx`:
  - Assembles `LiveClock`, `PunchCard`, and `AttendanceCalendar`.
- [x] Update root route `src/app/page.tsx` or redirects so authenticated users land on `/dashboard`.

#### Step 5.8: Full Regression Verification
- [x] Run `npm run typecheck && npm run test:run` ensuring 100% test pass rate across all suites.

#### Phase 5 Verification Chain
Employee logs in at `/login` $\rightarrow$ Redirected to `/dashboard` $\rightarrow$ Live IST clock updates every second with server-synced time $\rightarrow$ PunchCard displays assigned shift schedule $\rightarrow$ Clicks [PUNCH IN] $\rightarrow$ UI optimistically transitions to WORKING with live shift counter running $\rightarrow$ Clicks [TAKE BREAK] $\rightarrow$ UI transitions to ON_BREAK with break timer running $\rightarrow$ Clicks [BACK FROM BREAK] $\rightarrow$ UI transitions back to WORKING $\rightarrow$ Clicks [PUNCH OUT] $\rightarrow$ UI transitions to COMPLETED displaying status badge (`P`/`HD`/`A`) $\rightarrow$ Attendance calendar below updates to show today's status badge $\rightarrow$ Clicking the day cell opens `DayDetailModal` with the itemized break breakdown $\rightarrow$ ✅ Phase 5 Complete.

---

## 8. Phase 6: Single Sign-On (SSO) Bridge to CRM (Full TDD Format)

#### Root Cause
Employees and administrators need to navigate seamlessly from Capital Bridge HRM to Capital Bridge CRM without re-entering credentials (Rule BR-SSO-001, FR-SSO-001, TS-SSO-001). HRM must generate a short-lived (60-second), tamper-proof HMAC-SHA256 signed JWT containing the authenticated employee's identity (`userId`, `email`), issuer (`capital-bridge-hrm`), and expiration time, and provide a one-click UI action in the portal navigation bar that launches CRM's verified inbound SSO handler (`/api/auth/sso?token=...`) in a new tab.

> [!NOTE]
> **PREREQUISITE STATUS:** Phase 30 in `cb_crm` (Inbound SSO Token Handler & Permissions Seeding) is **100% complete and verified**. CRM endpoint `GET /api/auth/sso?token=...` is ready to accept and validate tokens generated by HRM.

#### Target Files
- `.env`, `.env.example`, `.env.test`, `.env.test.example` — `CRM_BASE_URL` and `SHARED_SSO_SECRET` configuration
- `src/service/sso.service.ts` — Token generation service generating HMAC-SHA256 signed JWT
- `src/app/api/auth/sso/token/route.ts` — Protected API route issuing the SSO bridge URL
- `src/components/layout/Navbar.tsx` — Header navigation `[Open CRM]` button with loading state
- `src/tests/ssoTokenIssuer.test.ts` — Service layer unit test suite (`TS-SSO-001`)
- `src/tests/ssoTokenRoute.test.ts` — API route integration test suite
- `src/tests/navbarCrmButton.test.tsx` — Navbar component test asserting button interaction and window.open

---

### Phase 6 Checklist

#### Step 6.1: Environment Configuration (`.env*`)
- [x] Add `CRM_BASE_URL="http://localhost:3000"` to `.env`, `.env.example`, `.env.test`, `.env.test.example`.

#### Step 6.2: RED State Test Creation for SSO Token Issuer (`src/tests/ssoTokenIssuer.test.ts`)
- [x] Create `src/tests/ssoTokenIssuer.test.ts` asserting:
  - Generates a 3-part base64url encoded JWT.
  - Header has `{ alg: "HS256", typ: "JWT" }`.
  - Payload contains `userId`, `email`, `iss: "capital-bridge-hrm"`, and `exp = Math.floor(Date.now() / 1000) + 60`.
  - Signature is valid HMAC-SHA256 using `SHARED_SSO_SECRET`.
  - Generates full redirect URL pointing to `${CRM_BASE_URL}/api/auth/sso?token=${token}`.
  - Rejects if user missing `id` or `email`.
- [x] Run `npm run test:run src/tests/ssoTokenIssuer.test.ts` $\rightarrow$ **CONFIRM RED** (Service does not exist).

#### Step 6.3: SSO Token Service Implementation (`src/service/sso.service.ts`) & GREEN State
- [x] Implement `src/service/sso.service.ts`:
  - `generateSsoToken(user: { id: string; email: string })`: creates HMAC-SHA256 JWT valid for 60 seconds.
  - `getSsoBridgeUrl(user: { id: string; email: string })`: generates full CRM SSO URL.
- [x] Re-run `npm run test:run src/tests/ssoTokenIssuer.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 6.4: RED State Test Creation for SSO Token API Route (`src/tests/ssoTokenRoute.test.ts`)
- [x] Create `src/tests/ssoTokenRoute.test.ts` asserting:
  - Unauthenticated request returns 401 Unauthorized (`AUTH_UNAUTHORIZED`).
  - Authenticated session returns 200 OK with `{ success: true, ssoUrl: string }`.
- [x] Run `npm run test:run src/tests/ssoTokenRoute.test.ts` $\rightarrow$ **CONFIRM RED** (Route does not exist).

#### Step 6.5: SSO Route Handler Implementation (`src/app/api/auth/sso/token/route.ts`) & GREEN State
- [x] Implement `GET /api/auth/sso/token`:
  - Check NextAuth session via `auth()`.
  - Return 401 if unauthenticated.
  - Call `getSsoBridgeUrl({ id: session.user.id, email: session.user.email })`.
  - Return `{ success: true, ssoUrl }`.
- [x] Re-run `npm run test:run src/tests/ssoTokenRoute.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 6.6: Navbar Component `[Open CRM]` Button & Verification (`src/components/layout/Navbar.tsx`, `src/tests/navbarCrmButton.test.tsx`)
- [x] Create `src/tests/navbarCrmButton.test.tsx` testing the `[Open CRM]` button.
- [x] Update `src/components/layout/Navbar.tsx`:
  - Add `[Open CRM]` button with `ExternalLink` icon.
  - Handle click: set loading state, call `/api/auth/sso/token`, open `ssoUrl` in new tab via `window.open(data.ssoUrl, '_blank', 'noopener,noreferrer')`.
  - Handle errors gracefully if request fails.
- [x] Re-run `npm run test:run src/tests/navbarCrmButton.test.tsx` $\rightarrow$ **CONFIRM GREEN**.

#### Step 6.7: Full Regression Verification
- [x] Run `npm run typecheck && npm run test:run && npm run build` ensuring 100% test pass rate across all suites.

#### Phase 6 Verification Chain
Authenticated user in HRM views Navbar $\rightarrow$ Clicks `[Open CRM]` $\rightarrow$ Button shows loading state $\rightarrow$ HRM calls `/api/auth/sso/token` $\rightarrow$ Service generates HMAC-SHA256 JWT with 60s TTL $\rightarrow$ Browser opens `http://localhost:3000/api/auth/sso?token=...` in new window $\rightarrow$ CRM validates signature and user status $\rightarrow$ CRM sets NextAuth session cookie and redirects to `/dashboard` $\rightarrow$ ✅ Phase 6 Complete.

---

### Post-Phase 6 Session Note: Federated Full SSO/SLO, UI Parity & Database Backup Guarantees

Following the completion of Phase 6, several critical architectural enhancements, design parity adjustments, and pipeline modernizations were implemented outside the original linear roadmap:

#### 1. Full Single Sign-Out (SLO) & Sole Identity Gatekeeper
- **Federated Session Eviction:** Implemented Option 1 (Full SLO). Signing out from either CRM or HRM evicts session cookies across both portals.
  - `cb_hrm/src/app/api/auth/slo/route.ts`: Clears `cb_hrm.session-token`, `__Secure-cb_hrm.session-token`, and CSRF cookies (`Max-Age: 0`) and validates callback redirection via `getSafeRedirectUrl`.
  - `cb_crm/src/app/api/auth/slo/route.ts`: Clears `authjs.session-token`, `__Secure-authjs.session-token`, and redirects cleanly to `${HRM_BASE_URL}/login`.
- **HRM Sole Gatekeeper:** Updated `cb_crm/src/middleware.ts` to strictly prohibit direct login attempts or unauthenticated dashboard visits, redirecting all unauthenticated traffic directly to `${HRM_BASE_URL}/login`.
- **Real-Time Cross-Tab Eviction (`SessionSyncProvider.tsx`):** Added a global window focus listener in both applications that queries `/api/auth/session` upon tab activation. If another tab or app logs out, switching back to any open tab immediately catches the destroyed session and redirects to `/login` without requiring manual page reloads.

#### 2. Design Parity, Lenis Smooth Scroll & Theme Tokens
- **Theme Tokens Refactoring:** Replaced hardcoded zinc/black backgrounds and white text across all attendance components (`PunchCard.tsx`, `LiveClock.tsx`, `AttendanceCalendar.tsx`, `DayDetailModal.tsx`) with semantic theme variables (`bg-card`, `bg-secondary`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`). Light theme now renders with crisp contrast and no dark card artifacts.
- **Header & Typography Alignment:** Aligned page and card headings with CRM styling (`font-serif`, `text-2xl font-bold tracking-tight text-foreground`, gold icon accents, `border-b border-border pb-4`).
- **Navbar Layout Refinements:**
  - Removed container `px-4 sm:px-6 lg:px-8` in `Navbar.tsx` to align the logo flush left (`pl-0`), exactly matching CRM.
  - Completely removed the `HRM` pill badge beside the logo.
  - Removed the dark pill background from the user avatar dropdown in light theme (`bg-secondary border-2 border-[#ffd700] text-foreground`).
- **Lenis Smooth Scroll:** Added `lenis` to HRM via `LenisProvider.tsx`, configured with CRM physics (`lerp: 0.1`, `duration: 1.2`, `smoothWheel: true`) and wrapped around `(portal)/layout.tsx`.

#### 3. ESLint 9 Flat Config & Quality Pipeline Standardization
- **ESLint v9 Flat Config:** Created `cb_hrm/eslint.config.mjs` matching Next.js 16 core-web-vitals and TypeScript standards with zero errors and zero warnings.
- **Pipeline Standardization:** Removed the ambiguous `"ci"` script (which conflicted with `npm ci` clean install) and standardized on:
  ```json
  "ci:quality": "npm run typecheck && npm run lint && npm run test:run && npm run build"
  ```
- **Verification:** 100% pass across TypeScript typechecking, ESLint, all 16 Vitest test suites (64 tests passing), and Next.js Turbopack production build.

#### 4. Shared Database Automated Backup & Minor Edge Case Note
- **Full Database Coverage:** The production backup cron job (which runs `createAndUploadBackup()` in `cb_crm/src/service/backup.service.ts`) executes `pg_dump "${DATABASE_URL}"`. Because HRM and CRM share the exact same PostgreSQL database (`cb_crm`), and `pg_dump` executes without table filters, all 21 tables (including all 7 HRM tables: `hrm_shifts`, `hrm_employee_shifts`, `hrm_attendance_records`, `hrm_break_records`, `hrm_holidays`, `hrm_leave_requests`, `hrm_attendance_audit_logs`) are automatically captured in `.sql.gz` archives and pushed to GoDaddy SFTP or Google Drive.
- **Minor Edge-Case Note:** In standard production environments where the `pg_dump` binary is installed (which produces the standard `.sql.gz` file for GoDaddy SFTP or Google Drive), **100% of HRM tables are backed up automatically**. The only exception is if the server environment lacks `pg_dump` entirely, causing it to fall back to the emergency JSON fallback (which was hardcoded to CRM Prisma models). As long as your production server generates `.sql.gz` backups, all HRM data is fully protected.

---

## 9. Phase 7: Leave Management & Admin Approval Workflow (Full TDD Format)

#### Root Cause
Employees need a structured, self-service workflow to apply for `CASUAL`, `SICK`, or `PRIVILEGED` leave with weekend-aware working-day calculation and overlap protection (Rule BR-LV-001, FR-LV-001). Administrators need real-time visibility into pending requests via a navigation notification badge (FR-LV-002) and the ability to approve or reject applications with audit metadata (`reviewedBy`, `reviewedAt`, `adminNotes`), automatically setting non-weekend attendance records in the approved range to `LV` while allowing an employee who later punches in on an approved leave date to override `LV` back to `IN_PROGRESS` (Rule BR-LV-002, FR-LV-003, FR-LV-004).

#### Target Files
- `src/repository/leave.repository.ts` — Prisma queries and transactional operations for `hrm_leave_requests` and `LV` attendance upserts
- `src/repository/attendance.repository.ts` — Support updating an existing `LV` attendance record when overridden by `punchIn`
- `src/service/leave.service.ts` — Leave submission validation (`LV_INVALID_DATE_RANGE`, `LV_EMPTY_REASON`, `LV_OVERLAPPING_REQUEST`), working-day counting, cancellation, balance/summary calculation, and transactional admin approve/reject workflows
- `src/service/attendance.service.ts` — Update `punchIn` and `getTodayShiftState` so punching in on a date marked `LV` overrides `LV` to `IN_PROGRESS` per Rule BR-LV-002
- `src/app/api/leaves/route.ts` — `GET /api/leaves` (personal history + balance summary) & `POST /api/leaves` (submit leave request)
- `src/app/api/leaves/[id]/cancel/route.ts` — `POST /api/leaves/[id]/cancel` (cancel employee's own `PENDING` leave)
- `src/app/api/admin/leaves/route.ts` — `GET /api/admin/leaves` (list company-wide leave requests with status filter & pending count)
- `src/app/api/admin/leaves/[id]/approve/route.ts` — `POST /api/admin/leaves/[id]/approve` (approve leave & auto-mark `LV` attendance)
- `src/app/api/admin/leaves/[id]/reject/route.ts` — `POST /api/admin/leaves/[id]/reject` (reject leave with mandatory explanation)
- `src/components/leaves/LeaveRequestModal.tsx` — Employee modal form for applying for leave with live working-days preview
- `src/components/leaves/LeaveHistoryList.tsx` — Personal leave balance cards, request list, status badges, and cancel action
- `src/app/(portal)/leaves/page.tsx` — Employee Leave Management portal page
- `src/components/leaves/AdminLeaveTable.tsx` — Admin leave review queue with filter tabs, approve action, and rejection reason modal
- `src/app/(admin)/layout.tsx` & `src/app/(admin)/admin/leaves/page.tsx` — Admin-only route shell (`user.role.code === 'ADMIN'`) and Leave Approvals page
- `src/components/layout/Navbar.tsx` — Add `Leaves` navigation link and Admin `Leave Approvals` link with live pending-requests badge (FR-LV-002)
- `src/tests/leave.test.ts` — Service-layer unit/integration tests (`TS-LV-001`, `TS-LV-002`, `TS-LV-003`, `LV_*` error codes, BR-LV-002 punch-in override)
- `src/tests/leaveRoute.test.ts` — API route integration tests for employee & admin leave endpoints
- `src/tests/leaveUi.test.tsx` — UI component tests for `LeaveRequestModal`, `Navbar` admin pending badge, and `AdminLeaveTable`

---

### Phase 7 Checklist

#### Step 7.1: RED State Test Creation for Leave Service (`src/tests/leave.test.ts`)
- [x] Create `src/tests/leave.test.ts` asserting:
  - `TS-LV-001`: Submitting `CASUAL` leave from `"2026-12-05"` to `"2026-12-07"` with reason `"Family wedding"` creates an `hrm_leave_requests` row with `status = "PENDING"` and `totalDays` excluding weekends (`Sat`/`Sun`).
  - `LV_INVALID_DATE_RANGE`: Submitting a request where `endDate < startDate` returns `{ success: false, error: { code: "LV_INVALID_DATE_RANGE", message: "End date cannot be earlier than start date." } }`.
  - `LV_EMPTY_REASON`: Submitting a blank or whitespace-only reason returns `{ success: false, error: { code: "LV_EMPTY_REASON", message: "A valid reason is required when submitting a leave request." } }`.
  - `TS-LV-002`: Submitting a request overlapping an existing `PENDING` or `APPROVED` leave returns `{ success: false, error: { code: "LV_OVERLAPPING_REQUEST", message: "You already have an active or pending leave request covering these dates." } }`; cancelled/rejected requests do not block re-application.
  - `TS-LV-003`: Admin approving a `PENDING` leave sets `status = "APPROVED"`, `reviewedBy`, `reviewedAt`, and creates/updates `hrm_attendance_records` with `status = "LV"` for all non-weekend dates in `[startDate, endDate]`.
  - Admin rejecting a `PENDING` leave requires non-empty `adminNotes` (`LV_EMPTY_REASON`), sets `status = "REJECTED"`, `reviewedBy`, `reviewedAt`, `adminNotes`, and does NOT create `LV` attendance records.
  - Employee cancelling their own `PENDING` leave transitions `status` to `"CANCELLED"`.
  - Rule BR-LV-002 override: Calling `punchIn(userId, punchTime)` on a date that already has an `LV` attendance record overrides that record's status from `"LV"` to `"IN_PROGRESS"` with the real `firstPunchIn` and timeliness fields instead of returning `ATT_ALREADY_PUNCHED_IN`.
- [x] Run `npm run test:run src/tests/leave.test.ts` $\rightarrow$ **CONFIRM RED** (Modules/functions do not exist).

#### Step 7.2: Repository Layer Implementation (`src/repository/leave.repository.ts`, `src/repository/attendance.repository.ts`)
- [x] Create `src/repository/leave.repository.ts` using Prisma (`hrm_leave_requests` & `hrm_attendance_records` only):
  - `findOverlappingLeaves(userId: string, startDate: string, endDate: string)` checking `status: { in: ['PENDING', 'APPROVED'] }` and `startDate <= reqEndDate && endDate >= reqStartDate`.
  - `createLeaveRequest(data)` creating an `hrm_leave_requests` row.
  - `findLeavesByUserId(userId: string)` ordered by `createdAt: 'desc'` including reviewer info (`id`, `name`).
  - `findLeaveById(id: string)` including applicant (`id`, `name`, `email`, `empId`, `role`) and reviewer.
  - `findAllLeaves(filters?: { status?: LeaveStatus })` for admins ordered by `createdAt: 'desc'`.
  - `countPendingLeaves()` returning total `PENDING` leave requests.
  - `cancelLeaveRequest(id: string)` updating `status = 'CANCELLED'`.
  - `approveLeaveInTransaction(id: string, adminId: string, workDates: string[], adminNotes?: string)` executing inside `prisma.$transaction`: updates leave to `APPROVED` (`reviewedBy`, `reviewedAt`, `adminNotes`) and upserts `hrm_attendance_records` (`status: 'LV'`) for each weekday in `workDates` (only overwriting if no active/completed punch record exists, or updating `status = 'LV'` when appropriate).
  - `rejectLeaveRequest(id: string, adminId: string, adminNotes: string)` updating `status = 'REJECTED'`, `reviewedBy`, `reviewedAt`, `adminNotes`.
- [x] In `src/repository/attendance.repository.ts`, add `overrideLeaveAttendanceOnPunchIn(id: string, data)` updating an `LV` record to `IN_PROGRESS` with `shiftId`, `firstPunchIn`, `isLate`, `lateMinutes`.

#### Step 7.3: Service Layer Logic & GREEN State (`src/service/leave.service.ts`, `src/service/attendance.service.ts`)
- [x] Create `src/service/leave.service.ts`:
  - `calculateWorkingDays(startDate: string, endDate: string): number` & `enumerateWeekdays(startDate: string, endDate: string): string[]` evaluating YYYY-MM-DD dates in IST and excluding Saturdays/Sundays.
  - `submitLeaveRequest(userId, input)` enforcing `LV_INVALID_DATE_RANGE`, `LV_EMPTY_REASON`, weekend/zero-working-day guard, and `LV_OVERLAPPING_REQUEST`.
  - `getMyLeaves(userId)` returning leave requests plus annual leave entitlement & used/remaining balance summary by `LeaveType`.
  - `cancelMyLeave(userId, leaveId)` verifying ownership and `PENDING` status.
  - `listAdminLeaves(status?)` and `getPendingLeaveCount()`.
  - `approveLeaveRequest(leaveId, adminId, adminNotes?)` enforcing `PENDING` state and invoking `approveLeaveInTransaction` across `enumerateWeekdays(startDate, endDate)`.
  - `rejectLeaveRequest(leaveId, adminId, adminNotes)` enforcing `PENDING` state and non-empty `adminNotes`.
- [x] Update `src/service/attendance.service.ts`:
  - In `punchIn`, if `existingRecordForDate?.status === 'LV'`, override it to `IN_PROGRESS` via `overrideLeaveAttendanceOnPunchIn` instead of rejecting with `ATT_ALREADY_PUNCHED_IN`.
  - In `getTodayShiftState`, if `todayRecord?.status === 'LV'`, allow `PunchCard` to show the leave notice while still permitting punch-in override.
- [x] Run `npm run test:run src/tests/leave.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 7.4: API Route Handlers & Route Tests (`src/app/api/leaves/`, `src/app/api/admin/leaves/`, `src/tests/leaveRoute.test.ts`)
- [x] Create `src/tests/leaveRoute.test.ts` (RED first, confirm failure) testing:
  - Unauthenticated calls to `/api/leaves` and `/api/admin/leaves/*` return `401`.
  - Non-admin (`BROKER`) calling `/api/admin/leaves`, `/api/admin/leaves/[id]/approve`, or `/api/admin/leaves/[id]/reject` returns `403` (`AUTH_FORBIDDEN`).
  - `POST /api/leaves` returns `201` on valid request, `400` on invalid date range or empty reason, and `409` on overlapping leave (`TS-LV-002`).
  - `GET /api/leaves` returns employee's requests and balance summary (`200`).
  - `POST /api/leaves/[id]/cancel` cancels pending leave (`200`).
  - `POST /api/admin/leaves/[id]/approve` approves leave as `ADMIN` (`200`) and creates `LV` attendance rows (`TS-LV-003`).
  - `POST /api/admin/leaves/[id]/reject` rejects leave with `adminNotes` (`200`) and returns `400` if `adminNotes` is missing/blank.
- [x] Implement routes with Zod validation, NextAuth `auth()` session checks, `session.user.role.code === 'ADMIN'` checks on `/api/admin/*`, and standardized `{ success, ... }` / `{ success: false, error: { code, message } }` JSON envelopes:
  - `src/app/api/leaves/route.ts`
  - `src/app/api/leaves/[id]/cancel/route.ts`
  - `src/app/api/admin/leaves/route.ts`
  - `src/app/api/admin/leaves/[id]/approve/route.ts`
  - `src/app/api/admin/leaves/[id]/reject/route.ts`
- [x] Run `npm run test:run src/tests/leaveRoute.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 7.5: Employee Leave Portal UI & Navbar Notification Badge
- [x] Create `src/components/leaves/LeaveRequestModal.tsx` with `LeaveType` selector (`CASUAL`, `SICK`, `PRIVILEGED`), IST `startDate`/`endDate` inputs, live working-days calculation preview, mandatory reason textarea, and inline API error display.
- [x] Create `src/components/leaves/LeaveHistoryList.tsx` displaying balance cards, status badges (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), admin review notes, and cancel button for `PENDING` requests.
- [x] Create `src/app/(portal)/leaves/page.tsx` assembling the Leave Management header, `[Apply for Leave]` trigger, `LeaveRequestModal`, and `LeaveHistoryList`.
- [x] Update `src/components/layout/Navbar.tsx` (and `(portal)/layout.tsx` if needed) to include:
  - `Leaves` link (`/leaves`) for all authenticated users.
  - Admin-only `Leave Approvals` link (`/admin/leaves`) with pending-request notification badge (`FR-LV-002`) when `user.role.code === 'ADMIN'`.

#### Step 7.6: Admin Leave Approval Page & UI Component Tests
- [x] Create `src/app/(admin)/layout.tsx` verifying session and redirecting non-`ADMIN` users to `/dashboard`.
- [x] Create `src/components/leaves/AdminLeaveTable.tsx` showing filter tabs (`PENDING`, `APPROVED`, `REJECTED`, `ALL`), employee details (`name`, `empId`, `role`), leave dates, working days, reason, `[Approve]` action, and `[Reject]` modal requiring `adminNotes`.
- [x] Create `src/app/(admin)/admin/leaves/page.tsx` rendering `AdminLeaveTable`.
- [x] Create `src/tests/leaveUi.test.tsx` (RED $\rightarrow$ GREEN) verifying `LeaveRequestModal` validation/submission, `Navbar` pending badge rendering for `ADMIN` vs hidden for `BROKER`, and `AdminLeaveTable` approve/reject interactions.

#### Step 7.7: Full Regression & Quality Verification
- [x] Run `npm run ci:quality` (`npm run typecheck && npm run lint && npm run test:run && npm run build`) ensuring 0 errors/warnings and 100% test pass rate.

#### Phase 7 Verification Chain
Employee logs in $\rightarrow$ Navigates to `/leaves` $\rightarrow$ Clicks `[Apply for Leave]`, selects `CASUAL` for Mon–Wed, enters reason, and submits $\rightarrow$ `POST /api/leaves` creates `hrm_leave_requests` (`status = PENDING`, `totalDays = 3`) $\rightarrow$ Duplicate overlapping submission returns `409 LV_OVERLAPPING_REQUEST` $\rightarrow$ Admin logs in and sees pending count badge in `Navbar` $\rightarrow$ Admin opens `/admin/leaves` and clicks `[Approve]` $\rightarrow$ `POST /api/admin/leaves/[id]/approve` sets leave `APPROVED` (`reviewedBy`, `reviewedAt`) and marks all 3 weekdays in `hrm_attendance_records` as `status = LV` $\rightarrow$ Employee's `/dashboard` calendar renders `LV` badges for those dates, and if the employee punches in on one of those dates, `status` overrides cleanly to `IN_PROGRESS` $\rightarrow$ ✅ Phase 7 Complete.

---

## 10. Phase 7.5: Dynamic Leave Types, Per-Employee Balances, Enum Hardening & Migration Safeguards (Full TDD Format)

> [!IMPORTANT]
> **Cross-Repository Sync:** The migration isolation guard (`scripts/verify-hrm-migrations.mjs`) and `db:migrate` standardization (`prisma migrate deploy`) in this phase are paired with **CRM Phase 32** in `cb_crm/CONTEXT/current_state.md`. Both repositories must enforce inverse shared-DB migration boundaries.

#### Root Cause
1. `LeaveType` (`CASUAL`, `SICK`, `PRIVILEGED`) and `ShiftCode` (`SHIFT_1700`–`SHIFT_1930`) are currently PostgreSQL enums, and annual leave quotas are hardcoded in `leave.service.ts`. Adding/removing leave types or defining new shifts in Phase 9 would require migrations, and there is no database support for per-employee custom balances, carry-forward rollovers, admin quota adjustments, or unpaid leave types.
2. `AttendanceStatus` in `prisma/schema.prisma` is missing `ANOMALY_STALE`, which is required by Decision 8 (`decision_log.md`), `BR-IST-004`, and `TS-STALE-001` for >16-hour forgotten punch-outs.
3. `package.json` currently exposes `"db:migrate": "prisma migrate dev"`, which is unsafe against the shared `cb_crm` PostgreSQL database because Prisma sees undeclared CRM tables as drift. Both `cb_hrm` (Phase 7.5) and `cb_crm` (Phase 32) need automated migration verification scripts and `prisma migrate deploy` standardization.

#### Target Files
- `CONTEXT/database_schema.md`, `CONTEXT/project_data.md`, `CONTEXT/decision_log.md`, `CONTEXT/test_scenarios.md` — Authoritative documentation updates (including Decision 10)
- `scripts/verify-hrm-migrations.mjs` & `src/tests/verifyMigrations.test.ts` — Automated SQL migration isolation guard
- `package.json` — Set `"db:migrate": "prisma migrate deploy"`, add `"db:verify-migrations"`, wire into `"ci:quality"` (remove `migrate dev` script)
- `prisma/schema.prisma` & `prisma/migrations/<timestamp>_dynamic_leave_types_balances_and_enum_hardening/migration.sql` — Single atomic `hrm_*` migration (`hrm_leave_types`, `hrm_leave_balances`, `hrm_leave_requests.leaveTypeId` backfill, `hrm_shifts.code -> String`, `AttendanceStatus += ANOMALY_STALE`)
- `prisma/seed.ts` — Idempotent upsert of default leave types (`CASUAL`, `SICK`, `PRIVILEGED`) and baseline balances
- `src/repository/leaveType.repository.ts`, `src/repository/leaveBalance.repository.ts`, `src/repository/leave.repository.ts`
- `src/service/leaveType.service.ts`, `src/service/leaveBalance.service.ts`, `src/service/leave.service.ts`, `src/service/attendance.service.ts`
- `src/app/api/leave-types/route.ts`, `src/app/api/leaves/route.ts`, `src/app/api/admin/leave-types/route.ts`, `src/app/api/admin/leave-types/[id]/route.ts`, `src/app/api/admin/leave-balances/route.ts`, `src/app/api/admin/leave-balances/adjust/route.ts`, `src/app/api/admin/leave-balances/carry-forward/route.ts`
- `src/components/leaves/LeaveRequestModal.tsx`, `src/components/leaves/LeaveHistoryList.tsx`, `src/components/leaves/AdminLeaveTypesManager.tsx`, `src/components/leaves/AdminLeaveBalancesManager.tsx`, `src/app/(admin)/admin/leaves/page.tsx`
- `src/components/attendance/AttendanceCalendar.tsx`, `src/components/attendance/DayDetailModal.tsx` — `ANOMALY_STALE` badge support
- `src/tests/verifyMigrations.test.ts`, `src/tests/leaveTypesAndBalances.test.ts`, `src/tests/leave.test.ts`, `src/tests/leaveRoute.test.ts`, `src/tests/leaveUi.test.tsx`

---

### Phase 7.5 Checklist

#### Step 7.5.1: Context Documentation Synchronization (`CONTEXT/`)
- [x] Update `CONTEXT/database_schema.md` with `hrm_leave_types`, `hrm_leave_balances`, `LeaveRequest.leaveTypeId`, `Shift.code: String`, and `AttendanceStatus.ANOMALY_STALE`.
- [x] Update `CONTEXT/project_data.md` (`BR-LV-001` dynamic types, per-employee balances, carry-forward, unpaid leave, and `ANOMALY_STALE` in `BR-ATT-002`).
- [x] Add Decision 10 to `CONTEXT/decision_log.md` documenting promotion of `LeaveType` and `ShiftCode` enums to dynamic master tables / `String` codes and shared-DB migration guardrails (referencing CRM Phase 32).
- [x] Add coded edge-case scenarios & error codes (`LV_INSUFFICIENT_BALANCE`, `LV_TYPE_INACTIVE`, `LV_TYPE_DUPLICATE`, `LV_TYPE_IN_USE`, `LV_INVALID_ADJUSTMENT`) to `CONTEXT/test_scenarios.md`.

#### Step 7.5.2: Migration Safety Guard & `db:migrate` Standardization (RED $\rightarrow$ GREEN, Synced with CRM Phase 32)
- [x] **RED Test (`src/tests/verifyMigrations.test.ts`):**
  - Assert valid `hrm_*` DDL (`CREATE TABLE "hrm_leave_types"`, `ALTER TABLE "hrm_shifts"`, `ALTER TYPE "AttendanceStatus"`, `FOREIGN KEY ... REFERENCES "users"("id")`) passes.
  - Assert forbidden CRM mutations (`ALTER TABLE "users"`, `DROP TABLE "shipments"`, `CREATE TABLE "invoices"`, `DROP TYPE "PaymentStatus"`) fail with clear error messages.
  - Run `npm run test:run src/tests/verifyMigrations.test.ts` $\rightarrow$ **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - Create `scripts/verify-hrm-migrations.mjs` validating all `prisma/migrations/*/migration.sql` files against the HRM-only allowlist (`hrm_*` tables and HRM enums).
  - Update `package.json`: change `"db:migrate": "prisma migrate deploy"`, add `"db:verify-migrations": "node scripts/verify-hrm-migrations.mjs"`, and include `npm run db:verify-migrations` in `"ci:quality"`.
  - Run `npm run test:run src/tests/verifyMigrations.test.ts` and `npm run db:verify-migrations` $\rightarrow$ **CONFIRM GREEN**.

#### Step 7.5.3: Single Atomic Prisma Schema Upgrade, Migration & Seed
- [x] Update `prisma/schema.prisma`:
  - Add `ANOMALY_STALE` to `AttendanceStatus`.
  - Change `Shift.code` to `String @unique`; remove `enum ShiftCode`.
  - Add `LeaveTypeConfig` (`hrm_leave_types`) and `LeaveBalance` (`hrm_leave_balances`, `@@unique([userId, leaveTypeId, year])`).
  - Update `LeaveRequest` (`leaveTypeId` FK $\rightarrow$ `hrm_leave_types.id`); remove `enum LeaveType`.
- [x] Author single atomic `prisma/migrations/<timestamp>_dynamic_leave_types_balances_and_enum_hardening/migration.sql` that:
  - Adds `'ANOMALY_STALE'` to `"AttendanceStatus"`.
  - Converts `"hrm_shifts"."code"` to `TEXT` and drops `"ShiftCode"`.
  - Creates `"hrm_leave_types"`, inserts default `CASUAL`, `SICK`, `PRIVILEGED` rows, adds `"leaveTypeId"` to `"hrm_leave_requests"`, backfills existing rows via `"leaveType"::TEXT`, enforces `NOT NULL` + FK, drops old `"leaveType"` column + `"LeaveType"` enum, and creates `"hrm_leave_balances"`.
- [x] Verify `npm run db:verify-migrations` passes on the new migration, apply cleanly to shared DB (without touching CRM tables), register in `_prisma_migrations`, and run `npx prisma generate`.
- [x] Update `prisma/seed.ts` to idempotently upsert default leave types (`CASUAL`, `SICK`, `PRIVILEGED`) and seed baseline current-year `hrm_leave_balances` for seeded users without overwriting custom admin edits; run `npm run db:seed`.

#### Step 7.5.4: RED State Test Creation for Dynamic Leave Types, Balances & Edge Cases (`src/tests/leaveTypesAndBalances.test.ts` & `src/tests/leave.test.ts`)
- [x] Create `src/tests/leaveTypesAndBalances.test.ts` and update `src/tests/leave.test.ts` covering all special & edge cases:
  - **Dynamic Leave Types:** Create custom type (`BEREAVEMENT`, code auto-uppercased), reject duplicate code case-insensitively (`LV_TYPE_DUPLICATE`), reject negative `defaultAnnualDays` or `maxCarryForwardDays`, update type quotas/rules, deactivate (`isActive = false`) blocking new submissions (`LV_TYPE_INACTIVE`) while preserving historical requests, block delete when requests/balances reference it (`LV_TYPE_IN_USE`), allow delete when unused.
  - **Per-Employee Custom Balances & Admin Adjustments:** Auto-provision default balance on first read/submit when no row exists; Admin overrides `entitledDays` (e.g., mid-year prorated 6 days) and applies positive/negative `adjustedDays` with audit note; reject adjustments resulting in negative total entitlement (`LV_INVALID_ADJUSTMENT`).
  - **Carry-Forward Rollover:** `runCarryForwardRollover(fromYear, toYear)` carries unused `fromYear` days (`max(0, entitled + carriedForward + adjusted - approvedUsed)`) into `toYear.carriedForwardDays` capped at `maxCarryForwardDays`; types with `allowCarryForward = false` carry `0`; re-running rollover is **idempotent** (does not double-add); `PENDING`/`REJECTED`/`CANCELLED` days are NOT deducted as used.
  - **Deduction, Insufficient Balance, Unpaid Leave & Cross-Year Edge Cases:**
    - Paid leave submission exceeding `remaining - pending` rejects with `LV_INSUFFICIENT_BALANCE` (400).
    - Half-day fractional balances (`0.5` adjustment/quota) calculate accurately.
    - Unpaid leave (`isPaid = false`, `defaultAnnualDays = 0`, e.g. `LWP`) succeeds even with `0` balance.
    - Cross-year leave request (e.g. `2026-12-30` to `2027-01-04`) counts working days per year or validates balance accurately across year boundary.
    - Concurrent/stale pending approval guard: approving a request when balance was reduced below `totalDays` rejects safely (`LV_INSUFFICIENT_BALANCE`) instead of silently going negative on paid leave.
    - `ANOMALY_STALE` status record in `getMonthlyAttendance` and `punchIn` (employee with prior `ANOMALY_STALE` shift can still punch in for today's shift).
- [x] Run `npm run test:run src/tests/leaveTypesAndBalances.test.ts src/tests/leave.test.ts` $\rightarrow$ **CONFIRM RED**.

#### Step 7.5.5: Repository & Service Implementation & GREEN State
- [x] Implement `src/repository/leaveType.repository.ts` and `src/repository/leaveBalance.repository.ts`; update `src/repository/leave.repository.ts` to join `leaveType` relation (`id`, `code`, `name`, `isPaid`, `isActive`, ...).
- [x] Implement `src/service/leaveType.service.ts` and `src/service/leaveBalance.service.ts`; update `src/service/leave.service.ts` (dynamic type lookup, balance initialization, deduction, carry-forward rollover, cross-year handling, paid vs unpaid rules).
- [x] Update `src/service/attendance.service.ts` (`ANOMALY_STALE` compatibility in `getMonthlyAttendance` & `punchIn`).
- [x] Run `npm run test:run src/tests/leaveTypesAndBalances.test.ts src/tests/leave.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 7.5.6: API Route Handlers & Route Tests (`src/tests/leaveRoute.test.ts`)
- [x] Update `src/tests/leaveRoute.test.ts` (RED $\rightarrow$ GREEN) covering:
  - `GET /api/leave-types` (returns active types for authenticated users; 401 if unauthenticated).
  - Updated `GET /api/leaves` & `POST /api/leaves` (accepts `leaveTypeId` or `leaveTypeCode`, enforces active type + balance, returns full breakdown `entitledDays`, `carriedForwardDays`, `adjustedDays`, `usedDays`, `pendingDays`, `remainingDays`).
  - `GET / POST /api/admin/leave-types` & `PATCH / DELETE /api/admin/leave-types/[id]` (ADMIN only; 403 for `BROKER`; 409 on duplicate or in-use delete).
  - `GET /api/admin/leave-balances`, `PUT /api/admin/leave-balances/adjust`, `POST /api/admin/leave-balances/carry-forward` (ADMIN only; 403 for `BROKER`; validates inputs & idempotency).
- [x] Implement all route handlers with Zod validation and `requireAuthenticatedUser` / `requireAdminUser`.

#### Step 7.5.7: UI Updates & Component Tests (`src/tests/leaveUi.test.tsx`)
- [x] Update `src/components/leaves/LeaveRequestModal.tsx` to dynamically render active leave types from `/api/leave-types` and show live remaining balance / unpaid indicator.
- [x] Update `src/components/leaves/LeaveHistoryList.tsx` to render dynamic balance cards (`Entitled`, `Carry-Forward`, `Adjusted`, `Used`, `Pending`, `Remaining`).
- [x] Create `src/components/leaves/AdminLeaveTypesManager.tsx` and `src/components/leaves/AdminLeaveBalancesManager.tsx`, and wire tabs into `src/app/(admin)/admin/leaves/page.tsx` (`Leave Requests`, `Leave Types`, `Employee Balances`).
- [x] Update `src/components/attendance/AttendanceCalendar.tsx` and `src/components/attendance/DayDetailModal.tsx` to render `ANOMALY_STALE` badge cleanly.
- [x] Update `src/tests/leaveUi.test.tsx` (RED $\rightarrow$ GREEN) verifying dynamic leave type dropdowns, balance breakdown cards, admin type CRUD, and admin quota adjustment/carry-forward triggers.

#### Step 7.5.8: Full Regression & Cross-Repo Verification
- [x] Run `npm run ci:quality` (`npm run typecheck && npm run lint && npm run db:verify-migrations && npm run test:run && npm run build`) ensuring 100% pass.

#### Phase 7.5 Verification Chain
Admin opens `/admin/leaves` $\rightarrow$ Creates new leave type `BEREAVEMENT` (`5` days/yr, paid) in `Leave Types` tab without any database migration $\rightarrow$ Opens `Employee Balances` tab, sets custom quota / `+2` adjustment for a broker, and runs year-end carry-forward rollover $\rightarrow$ Broker opens `/leaves` $\rightarrow$ Sees `BEREAVEMENT` and updated `Carry-Forward` / `Adjusted` / `Remaining` cards $\rightarrow$ Submits a `CASUAL` leave exceeding remaining days and receives `400 LV_INSUFFICIENT_BALANCE`, then submits within balance (`201`) $\rightarrow$ Admin approves $\rightarrow$ Balance deducts and `hrm_attendance_records` marks `LV` $\rightarrow$ `npm run ci:quality` runs `verify-hrm-migrations.mjs` and passes 100% $\rightarrow$ ✅ Phase 7.5 Complete.

---

## 11. Phase 8: Admin Attendance Command Center & Regularization (Full TDD Format)

#### Root Cause
Leadership and Administrators lack a centralized operational view of who is currently working, on break, late, on leave, offline, or stuck in a stale >16-hour shift (`FR-ADM-001`, `FR-ADM-002`, `BR-IST-004`). Additionally, when employees miss a punch-out or encounter system/connectivity issues, Administrators need a controlled regularization workflow to edit or create daily attendance records with a mandatory explanation that generates an immutable `AttendanceAuditLog` entry (`FR-ADM-003`, `FR-ADM-004`, `BR-REG-001`, `NFR-REL-003`, `TS-REG-001`, `TS-REG-002`, `TS-STALE-001`).

#### Target Files
- `src/repository/adminAttendance.repository.ts` — Batched company-wide roster queries (`users`, `hrm_attendance_records`, `hrm_break_records`, `hrm_employee_shifts`, `hrm_shifts`), stale-shift transition updates, transactional regularization + immutable `hrm_attendance_audit_logs` writes, and audit log history queries
- `src/service/adminAttendance.service.ts` — `markStaleShifts` (>16h `IN_PROGRESS` $\rightarrow$ `ANOMALY_STALE`), `getLiveRoster` (KPI aggregations + multi-filter evaluation), `regularizeAttendance` (edit existing or create missing `workDate` record, auto-close open breaks on regularization, recalculate gross/net/status, enforce `ADM_REGULARIZATION_REASON_REQUIRED`), and `getAttendanceAuditLogs`
- `src/app/api/admin/attendance/route.ts` — `GET /api/admin/attendance?date=YYYY-MM-DD&shiftId=...&roleCode=...&status=...&search=...` (`ADMIN` guarded)
- `src/app/api/admin/attendance/regularize/route.ts` — `POST /api/admin/attendance/regularize` (`ADMIN` guarded, Zod validated)
- `src/app/api/admin/attendance/[id]/audit-logs/route.ts` — `GET /api/admin/attendance/[id]/audit-logs` (`ADMIN` guarded)
- `src/app/api/admin/attendance/stale-check/route.ts` — `POST /api/admin/attendance/stale-check` (`ADMIN` guarded manual/cron trigger for `markStaleShifts`)
- `src/components/admin/LiveRosterTable.tsx` — Real-time KPI summary cards (*On Shift Now*, *On Break*, *Late Today*, *On Leave*, *Stale Anomalies*, *Offline*), filter bar, company roster table with inline expandable break drawers, audit trail drawer, and `[Regularize]` trigger
- `src/components/admin/AttendanceEditModal.tsx` — Admin regularization modal allowing IST punch-in/punch-out editing, status selection or auto-recalculation, break override/summary, and mandatory explanation (`reason`)
- `src/app/(admin)/admin/attendance/page.tsx` — Admin Attendance Command Center page
- `src/components/layout/Navbar.tsx` — Add `ADMIN`-only `Attendance` link (`/admin/attendance`)
- `src/tests/adminAttendance.test.ts` — Service-layer unit/integration tests (`TS-REG-001`, `TS-REG-002`, `TS-STALE-001`, KPI counts, filtering, missing-record regularization, open-break auto-close, audit immutability)
- `src/tests/adminAttendanceRoute.test.ts` — Route integration tests for all `/api/admin/attendance/*` endpoints
- `src/tests/adminAttendanceUi.test.tsx` — UI component tests for `LiveRosterTable`, `AttendanceEditModal`, and `Navbar` admin link

---

### Phase 8 Checklist

#### Step 8.1: RED State Test Creation for Admin Attendance Service (`src/tests/adminAttendance.test.ts`)
- [x] Create `src/tests/adminAttendance.test.ts` asserting:
  - `TS-STALE-001`: `markStaleShifts(now)` transitions any `IN_PROGRESS` record whose `firstPunchIn` is `> 16` continuous hours before `now` (`lastPunchOut = null`) to `status = "ANOMALY_STALE"` without setting `lastPunchOut`, while leaving shifts `<= 16` hours untouched as `IN_PROGRESS`.
  - `FR-ADM-001` / `FR-ADM-002`: `getLiveRoster({ date, shiftId, roleCode, status, search })` runs stale detection, returns accurate KPI metrics (`onShiftCount`, `onBreakCount`, `lateCount`, `onLeaveCount`, `staleCount`, `offlineCount`), classifies employees with no record as `OFFLINE` (or `WO` on weekends unless worked), and applies search/shift/role/status filters accurately.
  - `TS-REG-001`: `regularizeAttendance(adminId, payload)` edits an existing attendance record (e.g., missed punch-out or `ANOMALY_STALE` $\rightarrow$ sets `lastPunchOut`, recalculates `grossMinutes` and `netWorkMinutes`, updates `status = "P"`), sets `isRegularized = true`, and creates an immutable `hrm_attendance_audit_logs` record containing `adminId`, `previousValues`, `newValues`, and `reason`.
  - `TS-REG-002`: Calling `regularizeAttendance` with an empty or whitespace-only `reason` rejects with `{ success: false, error: { code: "ADM_REGULARIZATION_REASON_REQUIRED", message: "A mandatory explanation is required to edit or regularize an attendance record." } }`.
  - Edge case — Missing record regularization: Regularizing an `OFFLINE` employee for a given `(userId, workDate)` creates the `hrm_attendance_records` row with `isRegularized = true` and logs `previousValues: { existed: false }` in `hrm_attendance_audit_logs`.
  - Edge case — Open break auto-close on regularization: Regularizing an `IN_PROGRESS` / `ANOMALY_STALE` shift that still has an open `BreakRecord` (`breakEnd = null`) atomically closes the open break at `lastPunchOut` inside `prisma.$transaction` and sums break durations accurately.
  - Edge case — Invalid timestamps: Regularizing with `lastPunchOut < firstPunchIn` rejects with `VALIDATION_ERROR` (400).
- [x] Run `npm run test:run src/tests/adminAttendance.test.ts` $\rightarrow$ **CONFIRM RED** (Modules do not exist).

#### Step 8.2: Admin Attendance Repository Layer (`src/repository/adminAttendance.repository.ts`)
- [x] Implement `src/repository/adminAttendance.repository.ts` using Prisma (`hrm_*` mutations only; read-only queries on `users`, `roles`, `designations`):
  - `findStaleInProgressRecords(cutoffUtc: Date)` and `markRecordsAsStale(ids: string[])` updating `status = 'ANOMALY_STALE'`.
  - `findRosterSnapshotForDate(workDate: string)` executing parallel batched queries for active `users` (with `role`, `designation`), `hrm_attendance_records` for `workDate` (with `shift`, `breaks`, `_count.auditLogs`), and `hrm_employee_shifts` active on `workDate` (plus active master `hrm_shifts` catalog for filter dropdowns).
  - `findAttendanceForRegularizationById(id: string)` and `findAttendanceForRegularizationByUserDate(userId: string, workDate: string)`.
  - `regularizeAttendanceInTransaction(...)` executing inside `prisma.$transaction`: closes any open `hrm_break_records` if `lastPunchOut` is provided, creates or updates `hrm_attendance_records` (`isRegularized = true`), and inserts an immutable `hrm_attendance_audit_logs` row.
  - `findAuditLogsByAttendanceId(attendanceRecordId: string)` ordered by `createdAt: 'desc'` including `admin` (`id`, `name`, `email`).

#### Step 8.3: Admin Attendance Service Layer (`src/service/adminAttendance.service.ts`) & GREEN State
- [x] Implement `src/service/adminAttendance.service.ts`:
  - `markStaleShifts(referenceTime = new Date())`: Computes `16`-hour cutoff (`referenceTime - 16h`) and marks eligible `IN_PROGRESS` records as `ANOMALY_STALE`.
  - `getLiveRoster(filters)`: Runs `markStaleShifts` when querying today's/current roster, classifies each employee's live state (`WORKING`, `ON_BREAK`, `ANOMALY_STALE`, `ON_LEAVE`, `COMPLETED`, `OFFLINE`), computes KPI totals prior to UI filter narrowing (or alongside filtered rows), and evaluates `search`, `shiftId`, `roleCode`, `designationCode`, and `status` filters.
  - `regularizeAttendance(adminId, input)`: Enforces non-empty `reason` (`ADM_REGULARIZATION_REASON_REQUIRED`), validates IST timestamps (`lastPunchOut >= firstPunchIn`), recalculates `grossMinutes`, `totalBreakMinutes`, `netWorkMinutes`, evaluates or applies explicit `status` (`P`, `HD`, `A`, `LV`, `WO`), builds `previousValues` / `newValues` JSON snapshots, and executes `regularizeAttendanceInTransaction`.
  - `getAttendanceAuditLogs(attendanceRecordId)`.
- [x] Run `npm run test:run src/tests/adminAttendance.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 8.4: API Route Handlers & Route Tests (`src/app/api/admin/attendance/`, `src/tests/adminAttendanceRoute.test.ts`)
- [x] Create `src/tests/adminAttendanceRoute.test.ts` (RED first, confirm failure) testing:
  - Unauthenticated calls to `/api/admin/attendance/*` return `401` (`AUTH_UNAUTHORIZED`).
  - Non-admin (`BROKER`) calls return `403` (`AUTH_FORBIDDEN`).
  - `GET /api/admin/attendance?date=YYYY-MM-DD` returns `200` with `kpis`, `roster`, `shifts`, `roles` (and rejects invalid date format with `400`).
  - `POST /api/admin/attendance/regularize` returns `200` on valid edit with audit log created (`TS-REG-001`), and `400 ADM_REGULARIZATION_REASON_REQUIRED` on blank reason (`TS-REG-002`).
  - `GET /api/admin/attendance/[id]/audit-logs` returns chronological immutable audit trail (`200`).
  - `POST /api/admin/attendance/stale-check` marks >16h stale shifts and returns updated count (`200`).
- [x] Implement all 4 route handlers using `requireAdminUser()` and Zod validation:
  - `src/app/api/admin/attendance/route.ts`
  - `src/app/api/admin/attendance/regularize/route.ts`
  - `src/app/api/admin/attendance/[id]/audit-logs/route.ts`
  - `src/app/api/admin/attendance/stale-check/route.ts`
- [x] Run `npm run test:run src/tests/adminAttendanceRoute.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 8.5: Command Center UI Components, Page & Navigation (`src/components/admin/`, `src/app/(admin)/admin/attendance/page.tsx`, `src/components/layout/Navbar.tsx`)
- [x] Build `src/components/admin/AttendanceEditModal.tsx`:
  - Displays employee metadata, `workDate`, IST punch-in/punch-out inputs, status override selector (`Auto-calculate` or explicit `P` / `HD` / `A` / `LV` / `WO`), mandatory `reason` textarea, and inline API error display.
- [x] Build `src/components/admin/LiveRosterTable.tsx`:
  - Top KPI cards (*On Shift Now*, *On Break*, *Late Today*, *On Leave*, *Stale Anomalies*, *Offline*).
  - Filter toolbar: IST `date` picker, `search` input, `shift` selector, `role` selector, and `status` filter pills.
  - Roster table with status/tardiness/regularized badges, inline expandable break timeline drawer, audit history drawer/modal, and `[Regularize]` action button.
- [x] Build `src/app/(admin)/admin/attendance/page.tsx` assembling the Command Center header + `LiveRosterTable`.
- [x] Update `src/components/layout/Navbar.tsx` to include the `ADMIN`-only `Attendance` link (`/admin/attendance`).
- [x] Create `src/tests/adminAttendanceUi.test.tsx` (RED $\rightarrow$ GREEN) verifying KPI card counts, filter interactions, inline break drawer expansion, `AttendanceEditModal` regularization submission + error display, and `Navbar` admin link visibility.

#### Step 8.6: Full Regression & Quality Verification
- [x] Run `npm run ci:quality` (`npm run db:verify-migrations && npm run typecheck && npm run lint && npm run test:run && npm run build`) ensuring 100% pass rate across all suites.

#### Phase 8 Verification Chain
Broker forgets to punch out after 17 hours $\rightarrow$ Admin opens `/admin/attendance` (or triggers stale check) $\rightarrow$ System automatically transitions stale record to `ANOMALY_STALE` and highlights it in the *Stale Anomalies* KPI card and roster table $\rightarrow$ Admin filters roster, expands inline break drawer, and clicks `[Regularize]` $\rightarrow$ Enters verified IST punch-out time (`03:30`) and reason `"Home power cut verified with team lead"` $\rightarrow$ `POST /api/admin/attendance/regularize` closes any open break, recalculates `grossMinutes` / `netWorkMinutes` / `status = P`, sets `isRegularized = true`, and writes an immutable `hrm_attendance_audit_logs` entry $\rightarrow$ Roster refreshes showing `P` + `Regularized` badge and audit trail displays `previousValues` vs `newValues` $\rightarrow$ ✅ Phase 8 Complete.

---

## 12. Phase 9: Shift Master & Employee Shift Assignment (Full TDD Format)

#### Root Cause
Administrators currently have no self-service UI or API (`FR-ADM-005`) to manage master IST shift schedules (creating new shifts enabled by Phase 7.5's dynamic `Shift.code: String`, adjusting start times/durations/grace periods, or toggling availability) or to assign/reassign employees to shifts across effective date ranges (`hrm_employee_shifts`) with overlap conflict protection and historical auditability.

#### Target Files
- `src/repository/shift.repository.ts` — Prisma queries and transactions for `hrm_shifts` and `hrm_employee_shifts`
- `src/repository/attendance.repository.ts` — Ensure `getUserActiveShift` respects `effectiveFrom <= now` as well as `effectiveTo`
- `src/service/shift.service.ts` — Shift Master validation (`HH:mm` IST format, unique code normalization, duration/grace bounds) and employee shift assignment / overlap validation / auto-close reassignment
- `src/app/api/admin/shifts/route.ts` — `GET /api/admin/shifts` & `POST /api/admin/shifts` (`ADMIN` guarded)
- `src/app/api/admin/shifts/[id]/route.ts` — `PATCH /api/admin/shifts/[id]` (`ADMIN` guarded)
- `src/app/api/admin/shift-assignments/route.ts` — `GET /api/admin/shift-assignments` & `POST /api/admin/shift-assignments` (`ADMIN` guarded)
- `src/app/api/admin/shift-assignments/[id]/route.ts` — `PATCH` / `DELETE /api/admin/shift-assignments/[id]` (`ADMIN` guarded)
- `src/components/admin/ShiftMasterManager.tsx` — Master shift catalog viewer with create/edit shift modal and active toggle
- `src/components/admin/ShiftAssignmentModal.tsx` — Modal to assign/reassign an employee to a shift with `effectiveFrom`, optional `effectiveTo`, and `autoClosePrevious` toggle
- `src/app/(admin)/admin/shifts/page.tsx` — Admin Shift Management page assembling Shift Master & Employee Shift Assignments
- `src/components/layout/Navbar.tsx` — Add `ADMIN`-only `Shifts` link (`/admin/shifts`)
- `src/tests/shift.test.ts` — Service-layer unit/integration tests for Shift Master CRUD, effective-date resolution, overlap detection, and auto-close reassignment
- `src/tests/shiftRoute.test.ts` — Route integration tests for `/api/admin/shifts/*` and `/api/admin/shift-assignments/*`
- `src/tests/shiftUi.test.tsx` — UI component tests for `ShiftMasterManager`, `ShiftAssignmentModal`, and `Navbar` link

---

### Phase 9 Checklist

#### Step 9.1: RED State Test Creation for Shift Master & Assignment Service (`src/tests/shift.test.ts`)
- [x] Create `src/tests/shift.test.ts` asserting:
  - `listShifts()` returns all master shifts ordered by `startTime` with active employee assignment counts.
  - `createShift(input)` normalizes `code` to uppercase (`SHIFT_2000`), validates `HH:mm` 24-hour `startTime`, `durationMins > 0`, `graceMinutes >= 0`, and rejects duplicate codes (`SHIFT_DUPLICATE`, 409) or invalid times (`VALIDATION_ERROR`, 400).
  - `updateShift(id, input)` updates `displayName`, `startTime`, `durationMins`, `graceMinutes`, and `isActive`.
  - `assignEmployeeShift(input)` creates an `hrm_employee_shifts` assignment; rejects inactive shifts (`SHIFT_INACTIVE`, 400) and `effectiveTo < effectiveFrom` (`VALIDATION_ERROR`, 400).
  - Overlap validation: assigning an overlapping date range with `autoClosePrevious = false` rejects with `SHIFT_OVERLAPPING_ASSIGNMENT` (409).
  - Reassignment with `autoClosePrevious = true`: atomically sets `effectiveTo = effectiveFrom` on the prior open-ended assignment inside `prisma.$transaction` and creates the new active assignment.
  - Effective-date lookup: `getUserActiveShift(userId, atTime)` ignores future assignments (`effectiveFrom > atTime`) and expired assignments (`effectiveTo < atTime`).
- [x] Run `npm run test:run src/tests/shift.test.ts` $\rightarrow$ **CONFIRM RED** (Modules do not exist).

#### Step 9.2: Repository & Service Implementation (`src/repository/shift.repository.ts`, `src/service/shift.service.ts`, `src/repository/attendance.repository.ts`) & GREEN State
- [x] Implement `src/repository/shift.repository.ts`:
  - `findAllShiftsWithCounts()`, `findShiftById(id)`, `findShiftByCode(code)`, `createShiftRecord(data)`, `updateShiftRecord(id, data)`.
  - `findEmployeeShiftAssignments(filters?: { userId?: string; shiftId?: string })` including `user` and `shift`.
  - `findOverlappingEmployeeShifts(userId, effectiveFrom, effectiveTo, excludeId?)`.
  - `assignShiftInTransaction(data)` closing prior open assignment if `autoClosePrevious` is true and inserting new `EmployeeShift`.
  - `updateEmployeeShiftRecord(id, data)` and `deleteEmployeeShiftRecord(id)`.
- [x] Update `getUserActiveShift` in `src/repository/attendance.repository.ts` to filter `effectiveFrom: { lte: referenceTime }`.
- [x] Implement `src/service/shift.service.ts` enforcing all business rules and validations.
- [x] Run `npm run test:run src/tests/shift.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 9.3: API Route Handlers & Route Tests (`src/app/api/admin/shifts/`, `src/app/api/admin/shift-assignments/`, `src/tests/shiftRoute.test.ts`)
- [x] Create `src/tests/shiftRoute.test.ts` (RED $\rightarrow$ GREEN) verifying:
  - `401` when unauthenticated and `403 AUTH_FORBIDDEN` for `BROKER`.
  - `GET /api/admin/shifts`, `POST /api/admin/shifts`, `PATCH /api/admin/shifts/[id]`.
  - `GET /api/admin/shift-assignments`, `POST /api/admin/shift-assignments` (including `409 SHIFT_OVERLAPPING_ASSIGNMENT` and `autoClosePrevious`), `PATCH / DELETE /api/admin/shift-assignments/[id]`.
- [x] Implement all 4 route handlers with `requireAdminUser()` and Zod validation.

#### Step 9.4: Shift Master & Assignment UI + Navigation + Tests (`src/components/admin/`, `src/app/(admin)/admin/shifts/page.tsx`, `src/tests/shiftUi.test.tsx`)
- [x] Create `src/components/admin/ShiftMasterManager.tsx` (catalog list, create/edit shift modal, activate/deactivate toggle).
- [x] Create `src/components/admin/ShiftAssignmentModal.tsx` (employee & shift selectors, `effectiveFrom`, optional `effectiveTo`, `autoClosePrevious` checkbox, inline error display).
- [x] Create `src/app/(admin)/admin/shifts/page.tsx` assembling Shift Master + Employee Shift Assignments history & assignment trigger.
- [x] Update `src/components/layout/Navbar.tsx` to add `ADMIN`-only `Shifts` link (`/admin/shifts`).
- [x] Create `src/tests/shiftUi.test.tsx` (RED $\rightarrow$ GREEN) verifying Shift Master create/toggle, `ShiftAssignmentModal` submission/conflict display, and `Navbar` `Shifts` link visibility.

#### Step 9.5: Full Regression & Quality Verification
- [x] Run `npm run ci:quality` (`npm run db:verify-migrations && npm run typecheck && npm run lint && npm run test:run && npm run build`) ensuring 100% pass rate.

#### Phase 9 Verification Chain
Admin navigates to `/admin/shifts` $\rightarrow$ Creates custom shift `SHIFT_2000` (`20:00 - 04:30 IST`, `510` mins, `15` min grace) $\rightarrow$ Opens `[Assign Shift]` for a broker, selects `SHIFT_2000` effective today with `autoClosePrevious` enabled $\rightarrow$ Previous `SHIFT_1900` assignment receives `effectiveTo` and new `SHIFT_2000` assignment becomes active $\rightarrow$ Broker's `PunchCard` & `punchIn` immediately evaluate tardiness against `20:00 IST` $\rightarrow$ `npm run ci:quality` passes 100% $\rightarrow$ ✅ Phase 9 Complete.

---

## 12.5 Phase 9.5: Monthly Paid Leave Accrual, 3-Month Probation Cutoff, Admin Carry-Forward Edit & Cross-Repo Docs (Full TDD Format)

#### Root Cause
Upfront annual quotas across `CASUAL`, `SICK`, and `PRIVILEGED` leave types (`12/12/15` provisioned on Day 1) do not match company policy. Only one standard leave type (**Paid Leave**, code `PAID`) is used, credited incrementally at **`+1` day on the 1st of each eligible month** after a **3-month post-joining waiting period** governed by CRM's `users.dateOfJoining` (`<= 15th` starts on `joiningMonth + 3`; `> 15th` starts on `joiningMonth + 4`; `0` days with a UI prompt when `dateOfJoining` is `null`). Additionally, leave requests spanning month boundaries (e.g., `Nov 29 – Dec 1`) need validation evaluated up to the requested leave's month, Administrators need an inline **Edit** modal in `AdminLeaveTypesManager` to toggle year-end carry-forward (`allowCarryForward` / `maxCarryForwardDays`), and legacy `CASUAL`/`SICK`/`PRIVILEGED` records in the local DB need to be removed while keeping `CASUAL`/`SICK`/`PRIVILEGED` test scenarios archived cleanly.

#### Target Files
- `prisma/schema.prisma` — Expose existing CRM `users.dateOfJoining DateTime?` on HRM's read-only `User` model (zero migration required; run `prisma generate`)
- `prisma/seed.ts` — Seed only `PAID` (`Paid Leave`, `12` annual cap metadata, `isPaid: true`, `allowCarryForward: false`); preserve custom leave types without seeding `CASUAL`/`SICK`/`PRIVILEGED`
- `src/lib/dateUtils.ts` — Add `calculateMonthlyAccruedPaidLeaves(dateOfJoining, targetYear, asOfMonth)` helper anchored in IST
- `src/repository/leaveBalance.repository.ts` — Fetch `user.dateOfJoining` alongside balances cleanly
- `src/service/leaveBalance.service.ts` — Compute live monthly Paid Leave accrual (`asOfMonth` defaulted to current IST month for UI or `12` for past-year rollover), expose `hasJoiningDate`, preserve manual `adjustedDays` & `carriedForwardDays`, and support optional `asOfMonth` evaluation for leave-date projection
- `src/service/leave.service.ts` — Validate & approve Paid Leave against accrued balance up to each year-segment's end month (`Nov 29 – Dec 1` counts December's `+1`), returning `hasJoiningDate` in `getMyLeaves`
- `src/components/leaves/LeaveHistoryList.tsx` — Show missing-`dateOfJoining` contact-admin banner on `/leaves` when `hasJoiningDate === false`, and compact monthly accrual balance card
- `src/components/leaves/AdminLeaveTypesManager.tsx` — Add `Edit` modal/action to toggle `allowCarryForward`, `maxCarryForwardDays`, `name`, `defaultAnnualDays`, and `isPaid` on existing leave types
- `src/components/leaves/AdminLeaveBalancesManager.tsx` — Display live monthly accrued days (read-only) while keeping manual `adjustedDays` & `notes` editable
- `src/tests/leaveTypesAndBalances.test.ts`, `src/tests/leave.test.ts`, `src/tests/leaveRoute.test.ts`, `src/tests/leaveUi.test.tsx` — RED $\rightarrow$ GREEN coverage for `<= 15th` vs `> 15th` waiting period, 1st-of-month `+1` accrual, cross-month (`Nov 29 – Dec 1`) allowance & deduction, `dateOfJoining = null` (`0` + banner), carry-forward edit modal, and `PAID`-only workflows
- Cross-repo Markdown docs (`cb_hrm/CONTEXT/*`, `cb_crm/CONTEXT/*`, `SHARED_DATABASE_ARCHITECTURE_PATTERNS.md`) — Decision 11, Rule BR-LV-001, schema contracts, test scenarios (old archived + new added), operational guide

---

### Phase 9.5 Checklist

#### Step 9.5.1: Read-Only `User.dateOfJoining` Mirror & Archive/Update Test Scenarios & Cross-Repo Docs
- [x] Map `dateOfJoining DateTime?` in `prisma/schema.prisma` (`model User`) and run `npx prisma generate`.
- [x] Update `cb_hrm/CONTEXT/decision_log.md` (Decision 11), `project_data.md` (Rule BR-LV-001), `database_schema.md`, `test_scenarios.md` (mark old `CASUAL`/`SICK`/`PRIVILEGED` scenarios as `[ARCHIVED]` and add `TS-LV-006`..`TS-LV-010` + `TS-BAL-002`), `CLIENT_OPERATIONAL_GUIDE.md`, `TECHNICAL_ARCHITECTURE.md`, `cb_crm/CONTEXT/database_schema.md`, `cb_crm/CONTEXT/decision_log.md` (Decision 32 cross-ref), and `SHARED_DATABASE_ARCHITECTURE_PATTERNS.md`.

#### Step 9.5.2: RED State Test Creation for Monthly Accrual & Joining-Date Cutoff
- [x] Add RED unit/integration tests in `src/tests/monthlyLeaveAccrual.test.ts` (plus updated `leave.test.ts`, `leaveRoute.test.ts`, `leaveTypesAndBalances.test.ts`, `leaveUi.test.tsx`) asserting:
  - Joined `<= 15th` (e.g., `2026-11-15`) yields `0` in Nov/Dec/Jan and starts `+1`/month on Feb 1 (`2027-02`).
  - Joined `> 15th` (e.g., `2026-11-16`) yields `0` in Nov/Dec/Jan/Feb and starts `+1`/month on Mar 1 (`2027-03`).
  - Missing `dateOfJoining` (`null`) yields `0` accrued leaves and `hasJoiningDate: false`, rendering the contact-admin notice in `/leaves`.
  - Cross-month request (`Nov 30 – Dec 2`) evaluates accrued balance up to December, permits all 3 days when December's `+1` covers it, deducts immediately upon pending/approval, restores on cancel, and blocks double-spending.
  - `AdminLeaveTypesManager` Edit flow toggles `allowCarryForward` and updates `maxCarryForwardDays` via `PATCH /api/admin/leave-types/[id]`.
- [x] Run `npm run test:run src/tests/monthlyLeaveAccrual.test.ts` $\rightarrow$ **CONFIRM RED** (6/6 failed).

#### Step 9.5.3: Accrual Engine & Validation Implementation (`dateUtils.ts`, `leaveBalance.service.ts`, `leave.service.ts`) & GREEN State
- [x] Implement `calculateMonthlyAccruedPaidLeaves` in `src/lib/dateUtils.ts`.
- [x] Update `src/repository/leaveBalance.repository.ts`, `src/service/leaveBalance.service.ts`, and `src/service/leave.service.ts` to enforce monthly Paid Leave accrual, `dateOfJoining` cutoff, projected leave-month evaluation (`asOfMonth`), `adjustedDays` support, and carry-forward rollover.
- [x] Update `src/app/(portal)/leaves/page.tsx` and `/api/leaves` consumers for `hasJoiningDate`.
- [x] Run `npm run test:run src/tests/monthlyLeaveAccrual.test.ts` $\rightarrow$ **CONFIRM GREEN** (6/6 passed).

#### Step 9.5.4: UI Updates (`LeaveHistoryList.tsx`, `AdminLeaveTypesManager.tsx`, `AdminLeaveBalancesManager.tsx`)
- [x] Show missing-`dateOfJoining` notice banner in `LeaveHistoryList.tsx`.
- [x] Add Edit modal/form to `AdminLeaveTypesManager.tsx` to toggle `allowCarryForward` & cap on existing leave types.
- [x] Update `AdminLeaveBalancesManager.tsx` modal to show live monthly accrued entitlement alongside editable `adjustedDays` & `notes`.
- [x] Verify `src/tests/leaveUi.test.tsx` $\rightarrow$ **CONFIRM GREEN** (10/10 passed).

#### Step 9.5.5: Database Cleanup & Seed Update
- [x] Update `prisma/seed.ts` to seed only `PAID` (`Paid Leave`) and ensure dev accounts (`admin@`, `broker@`) have a valid dev `dateOfJoining` when missing.
- [x] Remove legacy `CASUAL`, `SICK`, `PRIVILEGED` leave types (and their dependent `hrm_leave_balances` / `hrm_leave_requests`) from the live local DB (`Deleted: { requests: 2, balances: 33, types: 3 }`) and execute `npm run db:seed`.

#### Step 9.5.6: Full Quality Verification
- [x] Run `npm run ci:quality` (`npm run db:verify-migrations && npm run typecheck && npm run lint && npm run test:run && npm run build`) ensuring 100% pass rate (29 test files / 133 tests passed, 0 lint errors/warnings).

#### Phase 9.5 Verification Chain
CRM sets an employee's `dateOfJoining` (e.g., `2026-06-16`) $\rightarrow$ Employee logs into HRM `/leaves` on `2026-11-28` $\rightarrow$ Waiting period (Jul, Aug, Sep) ended September; employee accrued `+1` on Oct 1 and `+1` on Nov 1 = `2` Paid Leaves $\rightarrow$ Employee applies for `Nov 29 – Dec 1` (3 weekdays) $\rightarrow$ System evaluates accrued entitlement through Dec (`3` days) $\rightarrow$ Request submits cleanly and reserves `3` days; Admin toggles Paid Leave carry-forward via Edit modal on `/admin/leaves`; employee without `dateOfJoining` sees `0` Paid Leaves and `"contact an administrator"` banner $\rightarrow$ `npm run ci:quality` passes 100% $\rightarrow$ ✅ Phase 9.5 Complete.

---

### Session Note (2026-12-01): Employee-Side 16-Hour Stale Shift Auto-Detection Fix

#### Root Cause
Previously, the 16-hour `ANOMALY_STALE` safeguard (`BR-IST-004`) ran only when an Administrator opened `/admin/attendance` (`getLiveRoster`) or when `/api/admin/attendance/stale-check` was triggered. If an employee forgot to punch out (e.g., closing the local server / leaving a shift open for >16 hours) and no admin opened `/admin/attendance`, returning to `/dashboard` (`GET /api/attendance/today`) kept showing the old `IN_PROGRESS` shift as active (`On Shift`) and blocked subsequent punch-ins.

#### Changes Made
- Shared constant `STALE_SHIFT_THRESHOLD_MS` (`16 * 60 * 60 * 1000`) exported in `src/lib/dateUtils.ts` and reused across `adminAttendance.service.ts` and `attendance.service.ts`.
- Added `markAttendanceRecordAsStale(id)` in `src/repository/attendance.repository.ts` and `resolveOrCloseStaleActiveAttendance(userId, referenceTime)` in `src/service/attendance.service.ts`.
- Enforced automatic stale transition (`status = ANOMALY_STALE`, preserving `lastPunchOut = null`) inside `getTodayShiftState()`, `punchIn()`, `punchOut()` (`ATT_SHIFT_STALE`), and `startBreak()` / `endBreak()` / `getCurrentBreakState()` (`src/service/break.service.ts`).
- Updated `src/components/attendance/PunchCard.tsx` to display `staleClosedWorkDate` banner when an overdue prior shift is auto-flagged on dashboard load, handle `ATT_SHIFT_STALE` gracefully, and render the `ANOMALY_STALE` badge cleanly in `COMPLETED` view.
- Verified RED $\rightarrow$ GREEN with `src/tests/staleShiftAutoDetection.test.ts` (4 tests) and `src/tests/punchCardUi.test.tsx` (3 tests), followed by `npm run ci:quality`.

---

### Session Note (2026-12-01): Financial Year (`April 1 – March 31`) Leave Cycle (Decision 12)

#### Root Cause
Leave balances, monthly Paid Leave accrual, cross-year splits, and Admin carry-forward rollovers previously measured years on a calendar basis (`Jan 1 – Dec 31`). Capital Bridge follows an **April 1 – March 31 Financial Year** (e.g., `FY 2026–27` spans `2026-04-01` to `2027-03-31`), so Jan–Mar belongs to the same Financial Year as the prior Apr–Dec rather than starting a new year at Jan 1.

#### Changes Made
- **FY Helpers & Monthly Accrual (`src/lib/dateUtils.ts`):** Added `getISTFinancialYear`, `getISTFinancialYearMonth` (`1=Apr ... 12=Mar`), `getFinancialYearForCalendarMonth`, `getFinancialYearDateRange`, and `formatFinancialYearLabel` (`FY YYYY–YY`), and updated `calculateMonthlyAccruedPaidLeaves` to accrue across Apr–Mar of `targetFyYear` (zero DB schema migration required — `hrm_leave_balances.year` holds the FY starting year integer `2026` = `FY 2026–27`).
- **Repository, Services, APIs & Seed:** Updated `findActiveUserLeaveRequestsForYear` (`src/repository/leave.repository.ts`), `enumerateWeekdayDetailsByYear` / default FY resolution / consecutive-FY guard `toYear === fromYear + 1` in `runCarryForwardRollover` (`src/service/leaveBalance.service.ts`, `src/service/leave.service.ts`), `/api/leaves`, `/api/admin/leave-balances`, and `prisma/seed.ts`.
- **UI Labels & Controls:** Updated `src/app/(portal)/leaves/page.tsx` (added employee Financial Year selector to view prior/current/upcoming FY balances), `src/components/leaves/AdminLeaveBalancesManager.tsx` (default Financial Year selection, `FY YYYY–YY` dropdown & rollover button `FY 2026–27 → FY 2027–28`, adjust modal header, and helper note), and `src/components/leaves/LeaveHistoryList.tsx` (`FY YYYY–YY` tag on balance cards).
- **Tests & Docs:** Added `src/tests/financialYearLeave.test.ts` (8 tests covering IST midnight Mar 31/Apr 1 boundaries, Dec 15/16, Jan 15, leap-year Feb 29 cutoffs, past/future default cutoffs, weekend-bridging cross-FY splits, Jan–Mar/cross-FY rollover deductions, and skipped-year rejection) verified RED $\rightarrow$ GREEN, expanded `leaveRoute.test.ts` and `leaveUi.test.tsx` (FY switching on both Admin & Employee portals), aligned `monthlyLeaveAccrual.test.ts` and `leaveTypesAndBalances.test.ts`, documented Decision 12, and updated `project_data.md`, `database_schema.md`, and `test_scenarios.md` (`TS-LV-011`).

---

## 13. Phase 10: Production Deployment (Railway) & CI/CD Pipeline (Full TDD Format)

#### Root Cause
Capital Bridge HRM is feature-complete locally (Phases 0–9.5), but lacks an automated GitHub Actions CI/CD pipeline (`.github/workflows/deploy-railway.yml`) and production-hardened runtime behavior before deploying alongside `cb_crm` in the existing Railway project:
1. A fresh PostgreSQL 16 container in GitHub Actions CI does not contain CRM-owned reference tables (`roles`, `designations`, `users`, `permissions`, `role_permissions`), which `hrm_*` foreign keys (`REFERENCES "users"("id")`), `prisma/seed.ts`, and integration tests require.
2. `prisma/seed.ts` currently inserts local development accounts (`admin@`, `broker@`) unconditionally, which must be skipped when `NODE_ENV === 'production'` to preserve `NFR-REL-001` (zero mutation of CRM `users` in production).
3. `GET /api/health` currently returns static JSON without verifying PostgreSQL connectivity (`SELECT 1`), `GET /api/auth/slo` only whitelists localhost origins instead of `CRM_BASE_URL` / `NEXT_PUBLIC_CRM_URL` / `NEXTAUTH_URL`, and `package.json`'s `"start"` script pins `-p 3001` instead of honoring Railway's `$PORT` (`next start -p ${PORT:-3001}`).
4. GitHub Actions CI must execute individual verification steps (matching `cb_crm`'s pipeline rather than bundling into `ci:quality`), including `npm run db:verify-migrations`, before deploying strictly to `--service "cb_hrm"`.

#### Target Files
- `.github/workflows/deploy-railway.yml` — Individual CI steps (`lint`, `typecheck`, `db:verify-migrations`, CI DB bootstrap + `prisma generate` + `prisma migrate deploy` + `db:seed`, `test:run`, `build`) + `deploy-to-railway` (`npx @railway/cli@latest up --ci --service "cb_hrm"`)
- `scripts/bootstrap-ci-crm-tables.mjs` — Idempotent CI-only bootstrap creating minimal read-only CRM reference tables (`roles`, `designations`, `users`, `permissions`, `role_permissions`) if absent in an ephemeral CI database
- `src/app/api/health/route.ts` — Database-backed healthcheck (`SELECT 1`) returning `200` (`status: 'healthy'`, `database: 'connected'`) or `500` (`status: 'unhealthy'`, `database: 'disconnected'`)
- `src/app/api/auth/slo/route.ts` — Dynamic `ALLOWED_ORIGINS` including configured `CRM_BASE_URL`, `NEXT_PUBLIC_CRM_URL`, and `NEXTAUTH_URL` production origins alongside localhost
- `prisma/seed.ts` — Guard development user/role fallback creation behind `NODE_ENV !== 'production'`
- `package.json` — Bind `"start"` to `${PORT:-3001}` for Railway `$PORT` compatibility while keeping local `3001` default
- `README.md` & `CONTEXT/deployment_guide.md` — Synced production deployment docs (`Postgres` Railway service variable `${{Postgres.DATABASE_URL}}`, `npm run db:verify-migrations`, `npx prisma migrate deploy && npm run start`)
- `src/tests/health.test.ts`, `src/tests/singleSignOut.test.ts`, `src/tests/phase10Pipeline.test.ts` — RED $\rightarrow$ GREEN tests covering DB healthcheck, production SLO origins, CI bootstrap script safety, production seed guard, and `.github/workflows/deploy-railway.yml` structure

---

### Phase 10 Checklist

#### Step 10.1: RED State Test Creation (`src/tests/health.test.ts`, `src/tests/singleSignOut.test.ts`, `src/tests/phase10Pipeline.test.ts`)
- [x] Update `src/tests/health.test.ts` asserting `GET /api/health` verifies database connectivity (`database: 'connected'`) and returns `500` with `status: 'unhealthy'` and `database: 'disconnected'` when the DB query fails.
- [x] Update `src/tests/singleSignOut.test.ts` asserting `getSafeRedirectUrl` allows production origins configured via `CRM_BASE_URL` / `NEXTAUTH_URL` (e.g., `https://crm.capitalbridgelogistics.com/api/auth/slo`) while continuing to block untrusted external origins.
- [x] Create `src/tests/phase10Pipeline.test.ts` asserting:
  - `scripts/bootstrap-ci-crm-tables.mjs` exports SQL/bootstrap logic that creates only CRM reference tables (`roles`, `designations`, `users`, `permissions`, `role_permissions`) with `CREATE TABLE IF NOT EXISTS`, contains zero `DROP`/`ALTER`/`TRUNCATE` or `hrm_*` mutations, and cleanly skips when `users` already exists.
  - `prisma/seed.ts` guards fallback role/dev-user inserts with `NODE_ENV !== 'production'`.
  - `.github/workflows/deploy-railway.yml` exists, runs individual CI steps (`npm run lint`, `npm run typecheck`, `npm run db:verify-migrations`, `npx prisma generate`, `node scripts/bootstrap-ci-crm-tables.mjs`, `npx prisma migrate deploy`, `npm run db:seed`, `npm run test:run`, `npm run build`) without invoking `npm run ci:quality`, and deploys exclusively via `npx @railway/cli@latest up --ci --service "cb_hrm"`.
  - `package.json` `"start"` script supports `$PORT` fallback to `3001` (`${PORT:-3001}`).
- [x] Run `npm run test:run src/tests/health.test.ts src/tests/singleSignOut.test.ts src/tests/phase10Pipeline.test.ts` $\rightarrow$ **CONFIRM RED**.

#### Step 10.2: Production Hardening & CI Bootstrap Implementation & GREEN State
- [x] Update `src/app/api/health/route.ts` to execute `await prisma.$queryRaw\`SELECT 1\`` and return `200` (`database: 'connected'`) or `500` (`database: 'disconnected'`).
- [x] Update `src/app/api/auth/slo/route.ts` to resolve `ALLOWED_ORIGINS` dynamically from localhost + `CRM_BASE_URL`, `NEXT_PUBLIC_CRM_URL`, and `NEXTAUTH_URL`.
- [x] Create `scripts/bootstrap-ci-crm-tables.mjs` for ephemeral CI PostgreSQL containers (no-op if `users` already exists).
- [x] Guard dev role/user creation in `prisma/seed.ts` with `process.env.NODE_ENV !== 'production'`.
- [x] Update `package.json` `"start"` script to `"next start -p ${PORT:-3001}"`.
- [x] Create `.github/workflows/deploy-railway.yml` with individual CI steps matching `cb_crm`'s workflow structure and targeted Railway deployment (`--service "cb_hrm"`).
- [x] Re-run `npm run test:run src/tests/health.test.ts src/tests/singleSignOut.test.ts src/tests/phase10Pipeline.test.ts` $\rightarrow$ **CONFIRM GREEN**.

#### Step 10.3: Documentation Sync (`README.md`, `CONTEXT/deployment_guide.md`)
- [x] Create `README.md` with project overview, local development (`3001`), scripts, and Railway deployment summary.
- [x] Update `CONTEXT/deployment_guide.md` so the Railway Postgres variable references `${{Postgres.DATABASE_URL}}`, Start Command uses `npx prisma migrate deploy && npm run start`, and the documented GitHub Actions YAML matches `.github/workflows/deploy-railway.yml` (including `npm run db:verify-migrations` and `scripts/bootstrap-ci-crm-tables.mjs`).

#### Step 10.4: Full Regression & Quality Verification
- [x] Run every individual CI quality check (`npm run lint`, `npm run typecheck`, `npm run db:verify-migrations`, `npm run test:run`, `npm run build`) and confirm 100% pass rate with zero errors or warnings.

#### Phase 10 Verification Chain
Developer pushes to `main` $\rightarrow$ GitHub Actions spins up clean PostgreSQL 16 service $\rightarrow$ Runs individual steps: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run db:verify-migrations`, `npx prisma generate`, `node scripts/bootstrap-ci-crm-tables.mjs`, `npx prisma migrate deploy`, `npm run db:seed`, `npm run test:run`, and `npm run build` $\rightarrow$ All checks pass $\rightarrow$ `deploy-to-railway` runs `npx @railway/cli@latest up --ci --service "cb_hrm"` without touching `cb_crm` $\rightarrow$ Railway boots `cb_hrm` on `$PORT`, runs `npx prisma migrate deploy && npm run start`, and verifies `GET /api/health` returns `200` with `{"status":"healthy","service":"cb_hrm","database":"connected"}` $\rightarrow$ ✅ Phase 10 Complete.

---

### Session Note (2026-12-02): Master Shift Edit/Safe-Delete, Light-Mode Contrast Fixes & Default `SHIFT_1830` Auto-Assignment

#### Changes Made
1. **Master Shift Edit Modal, Safe-Delete & 9-Hour Seed Update (`d08e98e`):**
   - Updated `MASTER_SHIFTS` in `prisma/seed.ts` to 9-hour (`durationMins: 540`) windows (`SHIFT_1700`–`SHIFT_1930`, e.g., `18:30 - 03:30 IST`, `19:00 - 04:00 IST`) with idempotent `upsert` updates on existing shift codes.
   - Added `deleteShiftRecord` / `findShiftWithUsageById` (`src/repository/shift.repository.ts`), `updateShift` / `deleteShift` with `SHIFT_IN_USE` (`409`) guard when referenced by `hrm_employee_shifts` or `hrm_attendance_records` (`src/service/shift.service.ts`), and `DELETE /api/admin/shifts/[id]` (`src/app/api/admin/shifts/[id]/route.ts`).
   - Built Edit Shift modal (aligned header/close/footer layout) and Delete button on Master Shift cards in `src/components/admin/ShiftMasterManager.tsx`; verified in `src/tests/shift.test.ts`, `src/tests/shiftRoute.test.ts`, and `src/tests/shiftUi.test.tsx`.
2. **Light-Mode UI Contrast Overhaul (`78f7f5a`):**
   - Standardized remaining pills/badges onto filled dark pills (`bg-zinc-900 text-[#ffd700] border border-amber-400/60`) and replaced low-contrast light-mode yellow/amber text, icons, spinners, links, and banner text with `text-amber-700` / `text-amber-800` (keeping `dark:text-[#ffd700]` / `dark:text-amber-400`) across `Navbar.tsx`, `LiveClock.tsx`, `PunchCard.tsx`, `AttendanceCalendar.tsx`, `DayDetailModal.tsx`, `AdminLeaveTable.tsx`, `AdminLeaveTypesManager.tsx`, `AdminLeaveBalancesManager.tsx`, `LeaveHistoryList.tsx`, `LeaveRequestModal.tsx`, `AttendanceEditModal.tsx`, `ShiftAssignmentModal.tsx`, `LiveRosterTable.tsx`, `ShiftMasterManager.tsx`, and `src/app/(admin)/admin/shifts/page.tsx`.
3. **Default `SHIFT_1830` (`18:30 - 03:30 IST`) Resolution & Auto-Materialized DB Assignments (`5269471` + Option 2 persistence):**
   - Added `DEFAULT_SHIFT_CODE = 'SHIFT_1830'` and `DEFAULT_SHIFT_EFFECTIVE_FROM = new Date('2026-01-01T00:00:00.000Z')` in `src/lib/constants.ts`.
   - Implemented runtime fallback for unassigned employees in `getUserActiveShift` (`src/repository/attendance.repository.ts`), `getTodayShiftState` (`src/service/attendance.service.ts` returning `assignedShift`), `getLiveRoster` (`src/service/adminAttendance.service.ts`), and `findAssignedShiftForUserDate` (`src/repository/adminAttendance.repository.ts`).
   - Added `ensureDefaultShiftAssignments(userIds?)` (`src/repository/shift.repository.ts`) using a transaction-level PostgreSQL advisory lock (`pg_advisory_xact_lock(7831042)`) to auto-insert real `SHIFT_1830` rows in `hrm_employee_shifts` for active users with zero assignment rows — wired into `listShifts`, `listEmployeeShiftAssignments`, `getShiftManagementSnapshot` (`src/service/shift.service.ts`), `getUserActiveShift`, `getLiveRoster`, and production-safe `prisma/seed.ts` backfill so Master Shift Catalog `Active Employees` counts and Shift Assignments tables reflect all default employees (including newly created CRM users) without duplicates.
   - Verified after final edits: `npm run lint`, `npm run typecheck`, `npm run db:verify-migrations`, `npm run test:run` (`32` test files / `162` tests passed, including new assertions in `attendance.test.ts`, `adminAttendance.test.ts`, and `shift.test.ts`), `npm run build`, and `npm run db:seed`.

---

## 14. Phase 11: Admin Analytics Dashboard, Attendance Timeline, Dynamic Stale (`shiftEnd + 3h`), Operational Rollover & Regularization Requests (Full TDD Format) — ✅ COMPLETED (Dec 7, 2026)

#### Root Cause
1. **Admin Role Isolation & Analytics Dashboard:** `ADMIN` users do not store personal attendance or shifts, yet `/dashboard` renders `PunchCard` + `AttendanceCalendar`, `/api/attendance/*` does not block `ADMIN`, `ADMIN` is included in `DEFAULT_SHIFT_ELIGIBLE_ROLES`, and unused roles (`DISPATCHER`, `OPERATIONS`) are not filtered out of `BROKER`/`ACCOUNTANT` scoping (`Decision 13`). Admins need a dedicated executive `/dashboard` featuring the 6 KPI cards (with `Offline` renamed to `Absent`), an Attendance Donut Chart (center = total active employees; slices = Present [`WORKING + ON_BREAK + P + HD`], On Leave [`LV`], Absent [`OFFLINE + A + ANOMALY_STALE`]), an *On Shift* alias card, a *Currently on Breaks* live-timer card, a *Total Breaks of the Day* 3-column summary card, and latest-2 preview cards for Pending Leave & Regularization requests.
2. **Restructured `/admin/attendance` & Calendar Enhancements:** Moving the KPI cards to `/dashboard` allows `/admin/attendance` to become a dedicated **Timeline Roster Table** (Alias, Status, proportional Work/Break Timeline with hover tooltips, live/final totals, `Regularize`, `Audit`, and clickable Employee Monthly Calendar modal). `AttendanceCalendar` day cells also need IST punch-in/out timestamps (`<in> - --:--` for `STALE`, `--:--` for `A`), and `DayDetailModal` needs the shared `<ShiftTimelineBar />`.
3. **Dynamic Stale (`shiftEnd + 3h`) & Post-Midnight Operational Rollover (`Decision 14`):** Fixed 16-hour stale detection delays anomaly flagging for 9-hour night shifts (should be `shiftEnd + 3h`, e.g., `07:00 IST` for `19:00–04:00`), and `getISTDateString()` resets `"Today"` at `00:00 IST` while night shifts are still running.
4. **Employee Regularization Request Workflow (`Decision 15`):** Employees need to submit regularization requests from calendar `DayDetailModal` (`hrm_regularization_requests`) for `ANOMALY_STALE`, `A`, `HD`, or `P` days, routed to a dedicated `/admin/regularizations` page with a live pending count badge in `Navbar` while keeping direct `[Regularize]` on `/admin/attendance`.

#### Target Files
- `prisma/schema.prisma`, `prisma/migrations/<timestamp>_add_regularization_requests/migration.sql`, `scripts/verify-hrm-migrations.mjs`, `src/tests/verifyMigrations.test.ts` — HRM-only `RegularizationRequest` (`hrm_regularization_requests`) + `RegularizationStatus` migration and isolation guard update
- `src/lib/constants.ts`, `src/lib/apiHelpers.ts`, `src/lib/dateUtils.ts` — Role allowlist/exclusion constants (`BROKER`, `ACCOUNTANT`, `ADMIN` shift exclusion), `requireAttendanceParticipantUser()`, dynamic stale cutoff helper, and `resolveOperationalWorkDate()`
- `src/repository/shift.repository.ts`, `src/repository/attendance.repository.ts`, `src/repository/adminAttendance.repository.ts`, `prisma/seed.ts` — Shift/role scoping (`BROKER` auto-default, `ACCOUNTANT` manual, `ADMIN`/`OWNER` excluded), running-shift operational date queries, and per-shift stale checks
- `src/repository/regularization.repository.ts` & `src/service/regularization.service.ts` — Employee regularization submission/cancellation and transactional Admin approval/rejection (writing `hrm_attendance_records` + `hrm_attendance_audit_logs`)
- `src/service/attendance.service.ts`, `src/service/adminAttendance.service.ts`, `src/service/break.service.ts` — Dynamic `shiftEnd + 3h` stale resolution, operational date resolution, Donut/Dashboard aggregations, and live active work/break totals
- `src/app/api/attendance/*/route.ts` — Enforce `requireAttendanceParticipantUser()` (`403 ATT_ROLE_NOT_ELIGIBLE` for `ADMIN`/`OWNER`)
- `src/app/api/regularizations/route.ts`, `src/app/api/regularizations/[id]/cancel/route.ts` — Employee regularization endpoints
- `src/app/api/admin/regularizations/route.ts`, `src/app/api/admin/regularizations/[id]/approve/route.ts`, `src/app/api/admin/regularizations/[id]/reject/route.ts` — Admin regularization queue endpoints
- `src/app/api/admin/attendance/route.ts`, `src/app/api/admin/attendance/employee/[userId]/monthly/route.ts` — Operational date resolution (`date` optional) & Admin employee monthly calendar endpoint
- `src/components/attendance/ShiftTimelineBar.tsx`, `src/components/attendance/AttendanceCalendar.tsx`, `src/components/attendance/DayDetailModal.tsx` — Shared timeline bar, cell punch times, timeline in modal, and employee regularization request form
- `src/components/admin/AdminDashboard.tsx`, `src/components/admin/AttendanceDonutChart.tsx`, `src/components/admin/LiveRosterTable.tsx`, `src/components/admin/EmployeeCalendarModal.tsx`, `src/components/admin/AdminRegularizationTable.tsx` — Admin Dashboard, Timeline Roster Table, Employee Calendar modal, and Admin Regularizations queue
- `src/components/layout/Navbar.tsx`, `src/app/(portal)/layout.tsx`, `src/app/(admin)/layout.tsx`, `src/app/(portal)/dashboard/page.tsx`, `src/app/(admin)/admin/regularizations/page.tsx` — Role-switched `/dashboard`, `Regularizations` nav tab + live pending badge
- Test files: `src/tests/verifyMigrations.test.ts`, `src/tests/roleIsolationAndShifts.test.ts`, `src/tests/dynamicStaleAndRollover.test.ts`, `src/tests/regularization.test.ts`, `src/tests/regularizationRoute.test.ts`, `src/tests/adminDashboardUi.test.tsx`, `src/tests/adminAttendanceUi.test.tsx`, `src/tests/attendanceCalendarUi.test.tsx`, `src/tests/regularizationUi.test.tsx`

---

### Phase 11 Checklist

#### Step 11.1: HRM-Only Migration (`hrm_regularization_requests`) & Migration Guard Update (RED → GREEN)
- [x] **RED Test (`src/tests/verifyMigrations.test.ts`):**
  - Assert `CREATE TYPE "RegularizationStatus"` and `CREATE TABLE "hrm_regularization_requests"` pass `validateHrmMigrationSql()`, while any CRM table mutation still fails.
  - Run `npm run test:run src/tests/verifyMigrations.test.ts` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - Add `'regularizationstatus'` to `HRM_OWNED_ENUMS` in `scripts/verify-hrm-migrations.mjs`.
  - Add `RegularizationStatus` enum (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`) and `RegularizationRequest` (`hrm_regularization_requests`) model (with relations on `User` and `AttendanceRecord`) to `prisma/schema.prisma`.
  - Author single HRM-only migration `prisma/migrations/<timestamp>_add_regularization_requests/migration.sql` (`CREATE TYPE "RegularizationStatus"`, `CREATE TABLE "hrm_regularization_requests"`, indexes, and FKs to `users` and `hrm_attendance_records`).
  - Run `npm run db:verify-migrations`, deploy via `npm run db:migrate`, and run `npm run db:generate`.
  - Re-run `npm run test:run src/tests/verifyMigrations.test.ts` → **CONFIRM GREEN**.

#### Step 11.2: Role Scoping (`BROKER` / `ACCOUNTANT` Only), `ADMIN` Shift Exclusion & Personal Attendance Guard (RED → GREEN)
- [x] **RED Test (`src/tests/roleIsolationAndShifts.test.ts`, `src/tests/attendanceRoute.test.ts`, `src/tests/monthlyAttendanceRoute.test.ts`):**
  - Assert `TS-ROLE-001`: `ADMIN` and `OWNER` calling `/api/attendance/today`, `punch-in`, `punch-out`, `break/start`, `break/end`, and `monthly` receive `403 ATT_ROLE_NOT_ELIGIBLE`, while `BROKER` and `ACCOUNTANT` succeed.
  - Assert `TS-ROLE-002`: `ensureDefaultShiftAssignments()` assigns `SHIFT_1830` only to unassigned `BROKER` users (NOT `ACCOUNTANT`, `ADMIN`, or `OWNER`) and deletes any existing `ADMIN`/`OWNER` rows in `hrm_employee_shifts`.
  - Assert `TS-ROLE-003`: `getLiveRoster()` `filtersMeta.roles` contains only `BROKER` and `ACCOUNTANT` (`BROKER` default), and rejects `DISPATCHER`/`OPERATIONS`/`ADMIN`/`OWNER` with `DisallowedRosterRoleError` (`400`).
  - Run `npm run test:run src/tests/roleIsolationAndShifts.test.ts` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - In `src/lib/constants.ts`: define `ALLOWED_ATTENDANCE_ROLES = ['BROKER', 'ACCOUNTANT']`, `EXCLUDED_ATTENDANCE_ROLES = ['ADMIN', 'OWNER']`, `DEFAULT_SHIFT_ELIGIBLE_ROLES = ['BROKER']`, and `EXCLUDED_SHIFT_ASSIGNMENT_ROLES = ['ADMIN', 'OWNER']`.
  - In `src/lib/apiHelpers.ts`: implement `requireAttendanceParticipantUser()` returning `403 ATT_ROLE_NOT_ELIGIBLE` when `role.code` is not an eligible attendance role (`ADMIN`/`OWNER`).
  - Wire `requireAttendanceParticipantUser()` into `src/app/api/attendance/{today,punch-in,punch-out,break/start,break/end,monthly}/route.ts`.
  - Update `src/repository/adminAttendance.repository.ts`, `src/service/adminAttendance.service.ts`, and `src/app/api/admin/attendance/route.ts` to filter active users/roles strictly to `ALLOWED_ATTENDANCE_ROLES`.
  - Re-run `npm run test:run src/tests/roleIsolationAndShifts.test.ts src/tests/attendanceRoute.test.ts src/tests/monthlyAttendanceRoute.test.ts src/tests/shift.test.ts` → **CONFIRM GREEN**.

#### Step 11.3: Dynamic Stale Cutoff (`shiftEnd + 3h`) & Post-Midnight Operational Date Rollover (RED → GREEN)
- [x] **RED Test (`src/tests/dynamicStaleAndRollover.test.ts`):**
  - Assert `TS-STALE-002`: `SHIFT_1900` (`19:00`, `durationMins = 540`) punched in at `19:00` stays `IN_PROGRESS` at `06:59 IST` and marks `ANOMALY_STALE` at `07:01 IST`; early arrival at `17:30 IST` remains `IN_PROGRESS` at `06:00 IST` (marking `ANOMALY_STALE` only after `07:00 IST`); custom 10h shift with open break marks `ANOMALY_STALE` at `shiftEnd + 3h`; unshifted record (`shiftId = null`) falls back to `firstPunchIn + 12h`.
  - Assert `TS-DATE-002`: At `01:30 IST` on `2026-12-08` (Saturday) with active `IN_PROGRESS` shifts on `2026-12-07`, `getLiveRoster({})` resolves `workDate = "2026-12-07"` and `isWeekend = false`; at `06:00 IST` with 0 open shifts and 0 Dec 8 records, resolves `"2026-12-07"`; at `12:05 IST` (or once Dec 8 has a punch), resolves `"2026-12-08"`; explicit `date: "2026-12-08"` always overrides.
  - Run `npm run test:run src/tests/dynamicStaleAndRollover.test.ts` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - In `src/lib/dateUtils.ts`: add `STALE_AFTER_SHIFT_END_MINS = 180`, `UNSHIFTED_STALE_FALLBACK_MS = 12 * 60 * 60 * 1000`, `OPERATIONAL_ROLLOVER_CUTOFF_HOUR_IST = 12`, `getPreviousISTDateString()`, and `computeShiftStaleDeadlineUtc(workDate, firstPunchIn, shift)`.
  - Update `resolveOrCloseStaleActiveAttendance` (`src/service/attendance.service.ts`) and `markStaleShifts` (`src/service/adminAttendance.service.ts` + `src/repository/adminAttendance.repository.ts`) to evaluate per-record `computeShiftStaleDeadlineUtc(...) < referenceTime`.
  - Implement `resolveOperationalWorkDate(referenceTime)` in `src/service/adminAttendance.service.ts` + helper queries in `src/repository/adminAttendance.repository.ts` (`hasAttendanceRecordsForDate`, `findLatestActiveOpenWorkDate`), and update `GET /api/admin/attendance` (`src/app/api/admin/attendance/route.ts`) so omitting `?date=` uses `resolveOperationalWorkDate()`.
  - Update existing stale tests (`src/tests/staleShiftAutoDetection.test.ts`, `src/tests/adminAttendance.test.ts`) to align with `Decision 14` (`shiftEnd + 3h` / `12h` fallback).
  - Re-run `npm run test:run src/tests/dynamicStaleAndRollover.test.ts src/tests/staleShiftAutoDetection.test.ts src/tests/adminAttendance.test.ts` → **CONFIRM GREEN**.

#### Step 11.4: Employee Regularization Requests & Admin Regularization Queue Service + APIs (RED → GREEN)
- [x] **RED Test (`src/tests/regularization.test.ts`, `src/tests/regularizationRoute.test.ts`):**
  - Assert `TS-REQ-REG-001` through `TS-REQ-REG-004`:
    - `submitRegularizationRequest` validates `REG_EMPTY_REASON`, `REG_INVALID_TIME_RANGE`, `REG_FUTURE_DATE_FORBIDDEN`, `REG_DUPLICATE_PENDING` (`409`), allows re-submission after `REJECTED`/`CANCELLED`, and supports both `ANOMALY_STALE` (existing record) and `A` (`attendanceRecordId = null`).
    - `cancelRegularizationRequest` enforces ownership (`403 REG_FORBIDDEN`) and `PENDING` status (`400 REG_INVALID_STATE`).
    - `approveRegularizationRequest` executes inside `prisma.$transaction` (supports optional Admin punch override, closes open breaks, updates/creates `hrm_attendance_records` with `isRegularized = true`, writes immutable `hrm_attendance_audit_logs`, sets `APPROVED`).
    - `rejectRegularizationRequest` enforces non-empty `adminNotes` (`400 REG_EMPTY_REASON`) without modifying attendance.
    - Route auth: `/api/regularizations*` rejects `ADMIN`/`OWNER` (`403 ATT_ROLE_NOT_ELIGIBLE`); `/api/admin/regularizations*` rejects `BROKER`/`ACCOUNTANT` (`403 AUTH_FORBIDDEN`); `/api/admin/attendance/employee/[userId]/monthly` allows `ADMIN` (`200`), rejects `BROKER` (`403`), and rejects `ADMIN`/`OWNER` targets (`403 ATT_ROLE_NOT_ELIGIBLE`).
  - Run `npm run test:run src/tests/regularization.test.ts src/tests/regularizationRoute.test.ts` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - Implement `src/repository/regularization.repository.ts` and `src/service/regularization.service.ts` (reusing timestamp/status evaluation helpers cleanly without duplicating `adminAttendance.service.ts` logic).
  - Implement routes:
    - `GET / POST /api/regularizations` (`src/app/api/regularizations/route.ts`)
    - `POST /api/regularizations/[id]/cancel` (`src/app/api/regularizations/[id]/cancel/route.ts`)
    - `GET /api/admin/regularizations` (`src/app/api/admin/regularizations/route.ts`, returning requests + `pendingCount`)
    - `POST /api/admin/regularizations/[id]/approve` (`src/app/api/admin/regularizations/[id]/approve/route.ts`)
    - `POST /api/admin/regularizations/[id]/reject` (`src/app/api/admin/regularizations/[id]/reject/route.ts`)
    - `GET /api/admin/attendance/employee/[userId]/monthly` (`src/app/api/admin/attendance/employee/[userId]/monthly/route.ts`)
  - Extend `getLiveRoster` / Admin Dashboard snapshot in `src/service/adminAttendance.service.ts` to expose `donut` counts (`present`, `onLeave`, `absent`, `totalActive`), `onShiftAliases`, `onBreakList`, `totalBreaksSummary`, and latest 2 pending leave + regularization previews (`GET /api/admin/dashboard` or `includeDashboard=1`).
  - Re-run `npm run test:run src/tests/regularization.test.ts src/tests/regularizationRoute.test.ts src/tests/adminAttendanceRoute.test.ts` → **CONFIRM GREEN**.

#### Step 11.5: Shared `<ShiftTimelineBar />`, Calendar Cell Punch Times & `DayDetailModal` Regularization Request UI (RED → GREEN)
- [x] **RED Test (`src/tests/attendanceCalendarUi.test.tsx`):**
  - Assert `TS-ATT-CAL-001`: Calendar cells display `HH:mm - HH:mm` for completed shifts, `<firstPunchIn> - --:--` for `ANOMALY_STALE`, `--:--` for `A`, and clean cells for `WO`/`LV`/future dates; initial month defaults to IST month.
  - Assert `DayDetailModal` renders `<ShiftTimelineBar />` with proportional green/blue work segments and red break segments + hover duration tooltips, and shows the **Request Regularization** form for `BROKER`/`ACCOUNTANT` (submitting to `POST /api/regularizations`) while hiding it in Admin read-only calendar inspection mode.
  - Run `npm run test:run src/tests/attendanceCalendarUi.test.tsx` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - Create `src/components/attendance/ShiftTimelineBar.tsx` (reusable proportional work/break segment builder + hover tooltips + IST endpoint labels).
  - Update `src/components/attendance/AttendanceCalendar.tsx` (accept optional `fetchUrl` / `readOnly` props for Admin reuse, render punch-in/out cell footer per `TS-ATT-CAL-001`, make `ANOMALY_STALE` clickable, use IST default month).
  - Update `src/components/attendance/DayDetailModal.tsx` (embed `<ShiftTimelineBar />`, embed employee Regularization Request form + existing request status badge when not `readOnly`).
  - Re-run `npm run test:run src/tests/attendanceCalendarUi.test.tsx` → **CONFIRM GREEN**.

#### Step 11.6: Admin Dashboard, Restructured Timeline Roster & `/admin/regularizations` Page (RED → GREEN)
- [x] **RED Test (`src/tests/adminDashboardUi.test.tsx`, `src/tests/adminAttendanceUi.test.tsx`, `src/tests/regularizationUi.test.tsx`):**
  - Assert `TS-ADM-DASH-001`: `<AdminDashboard />` renders the 6 KPI cards (with `Absent`), SVG `<AttendanceDonutChart />` (`totalEmployees` center, Present/Absent/On Leave slices), *On Shift* aliases card (all punched-in employees), *Currently on Breaks* live-duration card, *Total Breaks of the Day* 3-column summary, and *Pending Leave Requests* / *Pending Regularization Requests* cards (max 2 items + `View All` links to `/admin/leaves` and `/admin/regularizations`).
  - Assert `TS-ADM-TL-001` & `TS-ADM-TL-002`: `<LiveRosterTable />` omits KPI cards, defaults to server-resolved operational `workDate`, renders the Timeline Roster Table (Alias, Status, `<ShiftTimelineBar />`, live/final Work Time, Total Breaks, Total Break Time, `Regularize`, `Audit`), and opens `<EmployeeCalendarModal />` on employee click.
  - Assert `Navbar` renders `Regularizations` (`/admin/regularizations`) with live pending count badge for `ADMIN` and hides it for `BROKER`/`ACCOUNTANT`; `<AdminRegularizationTable />` filters (`PENDING`/`APPROVED`/`REJECTED`/`ALL`), approves (with optional time adjustment), and rejects (requiring `adminNotes`).
  - Run `npm run test:run src/tests/adminDashboardUi.test.tsx src/tests/adminAttendanceUi.test.tsx src/tests/regularizationUi.test.tsx` → **CONFIRM RED**.
- [x] **GREEN Implementation:**
  - Create `src/components/admin/AttendanceDonutChart.tsx` & `src/components/admin/AdminDashboard.tsx` (role-scoped `BROKER` default + `ACCOUNTANT` toggle, 1s break timer, auto-refresh).
  - Update `src/app/(portal)/dashboard/page.tsx` to render `<AdminDashboard />` for `ADMIN` and `<EmployeeDashboard />` for `BROKER`/`ACCOUNTANT`.
  - Refactor `src/components/admin/LiveRosterTable.tsx` (remove KPI cards, sync initial `workDate` from server response, render Timeline table + live elapsed work/break totals + `EmployeeCalendarModal`, retain `Regularize` + `Audit`).
  - Create `src/components/admin/EmployeeCalendarModal.tsx`, `src/components/admin/AdminRegularizationTable.tsx`, and `src/app/(admin)/admin/regularizations/page.tsx`.
  - Update `src/components/layout/Navbar.tsx`, `src/app/(portal)/layout.tsx`, and `src/app/(admin)/layout.tsx` to pass & live-poll `pendingRegularizationCount` (`hrm:regularizations-updated` event + `Regularizations` nav link).
  - Re-run `npm run test:run src/tests/adminDashboardUi.test.tsx src/tests/adminAttendanceUi.test.tsx src/tests/regularizationUi.test.tsx` → **CONFIRM GREEN**.

#### Step 11.7: Full Regression & Quality Verification
- [x] Run `npm run ci:quality` (`npm run db:verify-migrations && npm run typecheck && npm run lint && npm run test:run && npm run build`) — 100% pass with zero errors or warnings.

#### Phase 11 Verification Chain
1. `ADMIN` logs in → `/dashboard` renders Admin Dashboard (6 KPIs with `Absent`, Donut Chart with total active employees, On Shift aliases, Currently on Breaks live timer, Total Breaks 3-column summary, and max-2 Pending Leave/Regularization preview cards) while any call to `/api/attendance/*` as `ADMIN` returns `403 ATT_ROLE_NOT_ELIGIBLE`.
2. At `01:30 IST` after midnight, Admin opens `/admin/attendance` → Operational date stays on yesterday's active night shift; KPI cards are gone; Timeline Roster Table displays Alias, Status, green/blue-and-red Timeline bar with hover tooltips, live work/break totals, `Regularize`, `Audit`, and clickable Employee Calendar modal.
3. Broker forgets to punch out on `SHIFT_1900` (`19:00–04:00`) → At `07:01 IST` (`shiftEnd + 3h`), record auto-marks `ANOMALY_STALE` → Broker views calendar (seeing `19:00 - --:--` on that cell and `--:--` on Absent days), clicks the day to open `DayDetailModal` with `<ShiftTimelineBar />`, and submits a Regularization Request.
4. `ADMIN` sees the pending badge increment on `Regularizations` in `Navbar` and in the Dashboard preview card → Opens `/admin/regularizations`, clicks `[Approve]` → `hrm_attendance_records` updates inside `prisma.$transaction`, immutable `AttendanceAuditLog` is created, and Broker's calendar cell updates to `19:00 - 04:00` with `P` + `Regularized` → `npm run ci:quality` passes 100% → ✅ Phase 11 Complete.

---

## 15. Phase 12: CRM-Synced IP Restriction Enforcement, Admin Calendar Regularization, Separate Break Regularization & Field-Level Audit Ledger (Full TDD Format)

#### Root Cause & Requirements
1. **CRM-Synced IP Restriction (Backend + Frontend):** `cb_hrm` is the login front-door for both portals yet lacks `allowed_ips` enforcement on login, SSR layouts, middleware, and API endpoints (`Decision 16`).
2. **Admin Employee Calendar Direct Regularization:** Opening an employee's calendar from `/admin/attendance` shows `DayDetailModal` in strict read-only view without a quick Admin regularize action.
3. **Separate Break Regularization Workflow (`hrm_break_regularization_requests`, Including `IN_PROGRESS` Shifts):** Employees need a dedicated break regularization flow (`ADD` / `EDIT` / `DELETE` break intervals, including mid-shift while `IN_PROGRESS`), cleanly separated from Attendance punch regularization (`hrm_regularization_requests`).
4. **Read-Only Field-Level Audit Ledger (`hrm_attendance_audit_logs`):** Admins (and future HR roles) need an immutable per-field audit history table (analogous to CRM `shipment_audit_logs`) recording **who** made the change (`adminId` + `changedByRole`), **category** (`ATTENDANCE` | `BREAK`), **source** (`DIRECT_EDIT` | `REQUEST_APPROVAL`), **field changed**, **original value**, **new value**, and **reason**, displayed in a read-only **Audit History** tab on `/admin/regularizations` (one page with 2 tabs: `Regularization Requests` with Attendance & Break side-by-side columns | `Audit History`).

#### Target Files
- `prisma/schema.prisma`, `prisma/migrations/<timestamp>_add_break_regularization_and_field_audit/migration.sql`, `scripts/verify-hrm-migrations.mjs`, `scripts/bootstrap-ci-crm-tables.mjs`, plus `cb_crm` migration guard sync (`cb_crm/scripts/verify-crm-migrations.mjs`, `cb_crm/src/tests/verifyMigrations.test.ts`)
- `src/lib/ipUtils.ts`, `src/repository/ipRestriction.repository.ts`, `src/service/ipRestriction.service.ts`
- `src/middleware.ts`, `src/app/ip-blocked/page.tsx`, `src/lib/auth.ts`, `src/service/auth.service.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/sso/token/route.ts`, `src/lib/apiHelpers.ts`, `src/app/(portal)/layout.tsx`, `src/app/(admin)/layout.tsx`
- `src/repository/breakRegularization.repository.ts`, `src/service/breakRegularization.service.ts`, `src/repository/adminAttendance.repository.ts`, `src/service/adminAttendance.service.ts`, `src/service/regularization.service.ts`
- `src/app/api/break-regularizations/route.ts`, `src/app/api/break-regularizations/[id]/cancel/route.ts`, `src/app/api/admin/break-regularizations/route.ts`, `src/app/api/admin/break-regularizations/[id]/approve/route.ts`, `src/app/api/admin/break-regularizations/[id]/reject/route.ts`, `src/app/api/admin/audit-logs/route.ts`, `src/app/api/admin/attendance/regularize/route.ts`
- `src/components/admin/EmployeeCalendarModal.tsx`, `src/components/attendance/AttendanceCalendar.tsx`, `src/components/attendance/DayDetailModal.tsx`, `src/components/admin/AttendanceEditModal.tsx`, `src/components/admin/AdminRegularizationTable.tsx`, `src/components/admin/AdminAuditLogTable.tsx`, `src/app/(admin)/admin/regularizations/page.tsx`, `src/components/layout/Navbar.tsx`
- Test files: `src/tests/verifyMigrations.test.ts`, `src/tests/ipRestriction.test.ts`, `src/tests/ipEnforcementRoutes.test.ts`, `src/tests/breakRegularization.test.ts`, `src/tests/regularizationAuditLog.test.ts`, `src/tests/breakRegularizationUi.test.tsx`

---

### Phase 12 Checklist

#### Step 12.1: HRM-Only Break Regularization + Audit Ledger Migration & CRM Guard Sync (RED → GREEN)
- [x] **RED Test (`src/tests/verifyMigrations.test.ts`):**
  - Assert migration SQL creating `BreakRegularizationAction` enum, `CREATE TABLE "hrm_break_regularization_requests"`, and `ALTER TABLE "hrm_attendance_audit_logs"` passes `validateHrmMigrationSql()` while any CRM table mutation still fails.
- [x] **GREEN Implementation:**
  - Sync `cb_crm/scripts/verify-crm-migrations.mjs` and `cb_crm/src/tests/verifyMigrations.test.ts` with `'breakregularizationaction'` + `'hrm_break_regularization_requests'` check.
  - Add read-only `model AllowedIp` (`@@map("allowed_ips")`) to `cb_hrm/prisma/schema.prisma` and `allowed_ips` DDL to `scripts/bootstrap-ci-crm-tables.mjs`.
  - Add `BreakRegularizationAction` enum, `BreakRegularizationRequest` (`hrm_break_regularization_requests`) model, and field-level columns on `AttendanceAuditLog` (`employeeId`, `changedByRole`, `category`, `source`, `fieldChanged`, `oldValue`, `newValue`) in `prisma/schema.prisma`.
  - Update `scripts/verify-hrm-migrations.mjs`, author & deploy HRM-only migration (`npm run db:migrate && npm run db:generate`), and verify `cb_hrm_test` syncs cleanly via `globalSetup.ts`.

#### Step 12.2: CRM-Parity IP Utility, Service & Auth/API/SSR/Middleware Guards (RED → GREEN)
- [x] **RED Test (`src/tests/ipRestriction.test.ts`, `src/tests/ipEnforcementRoutes.test.ts`):**
  - Cover `TS-IP-001..004`: IPv4/IPv6/CIDR matching, disabled IP denial, loopback defaults, `'settings:ip-restrictions'` + `ADMIN` bypass, NextAuth login + `/api/auth/login` rejection (`403 AUTH_UNAUTHORIZED_IP`), `requireAuthenticatedUser()` / attendance / leave / regularization / break-regularization / admin / SSO token routes rejecting with `403 IP_RESTRICTED`, and SSR layouts redirecting blocked sessions to `/ip-blocked`.
- [x] **GREEN Implementation:**
  - Port `src/lib/ipUtils.ts`, `src/repository/ipRestriction.repository.ts`, and `src/service/ipRestriction.service.ts` (CRM `allowed_ips` + `role_permissions` as single source of truth).
  - Enforce `isAccessAllowedFromIp` in `src/lib/auth.ts`, `src/service/auth.service.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/sso/token/route.ts`, `src/lib/apiHelpers.ts`, `src/app/(portal)/layout.tsx`, and `src/app/(admin)/layout.tsx`.
  - Add `src/middleware.ts` and `src/app/ip-blocked/page.tsx`.
  - Confirm `npm run test:run src/tests/ipRestriction.test.ts src/tests/ipEnforcementRoutes.test.ts` GREEN.

#### Step 12.3: Separate Break Regularization Workflow (`IN_PROGRESS` Included) & Field-Level Audit Ledger Backend (RED → GREEN)
- [x] **RED Test (`src/tests/breakRegularization.test.ts`, `src/tests/regularizationAuditLog.test.ts`):**
  - Cover `TS-BRK-REG-001..003`: Employee break requests (`ADD` / `EDIT` / `DELETE`) on closed, `ANOMALY_STALE`, and active `IN_PROGRESS` shifts (`lastPunchOut = null` preserved!), overlap/out-of-bounds/inverted break interval validation, separation from attendance punch requests, transactional `applyRegularizationTx` break syncing + `hrm_attendance_audit_logs` per-field rows (`adminId`, `changedByRole`, `employeeId`, `category`, `source`, `fieldChanged`, `oldValue`, `newValue`), `GET /api/admin/audit-logs` filtering, and strict `requireAdminUser()` / `requireAttendanceParticipantUser()` backend gates.
- [x] **GREEN Implementation:**
  - Create `src/repository/breakRegularization.repository.ts` and `src/service/breakRegularization.service.ts` (reusing shared break validation & transactional audit writer).
  - Update `src/repository/adminAttendance.repository.ts`, `src/service/adminAttendance.service.ts`, and `src/service/regularization.service.ts` to write CRM-style per-field `hrm_attendance_audit_logs` rows (retaining `previousValues`/`newValues` snapshots) and sync `hrm_break_records` when `breaks` array is passed.
  - Create API routes: `/api/break-regularizations`, `/api/break-regularizations/[id]/cancel`, `/api/admin/break-regularizations`, `/api/admin/break-regularizations/[id]/approve`, `/api/admin/break-regularizations/[id]/reject`, `/api/admin/audit-logs`, and update `/api/admin/attendance/regularize` + `/api/admin/attendance/[id]/audit-logs`.
  - Confirm `npm run test:run src/tests/breakRegularization.test.ts src/tests/regularizationAuditLog.test.ts` GREEN.

#### Step 12.4: Admin Calendar Regularize UI, Employee Break Request UI & 3-Tab `/admin/regularizations` Page (RED → GREEN)
- [x] **RED Test (`src/tests/breakRegularizationUi.test.tsx`):**
  - Cover `TS-ADM-CAL-REG-001` & `TS-BRK-REG-002..004`:
    - `EmployeeCalendarModal` -> `AttendanceCalendar` -> `DayDetailModal` hides employee buttons and renders Admin **`Regularize Attendance`** trigger opening `<AttendanceEditModal />` with break-interval editor (`+ Add Break`, edit, remove).
    - Employee `DayDetailModal` offers **Request Attendance Regularization** (for closed/stale/absent days) and **Request Break Regularization** (including on `IN_PROGRESS` shifts!) submitting to the respective endpoints.
    - `/admin/regularizations` renders 1 page with 2 tabs (**Regularization Requests** with side-by-side Attendance Regularizations & Break Regularizations columns | **Audit History (Read-Only)**), combined pending badge in `Navbar`, combined top-2 pending preview in `AdminDashboard`, and read-only Who/When/Field/Original/New/Reason rows in Tab 2.
- [x] **GREEN Implementation:**
  - Update `EmployeeCalendarModal.tsx`, `AttendanceCalendar.tsx`, `DayDetailModal.tsx`, `AttendanceEditModal.tsx`, `AdminRegularizationTable.tsx`, `AdminBreakRegularizationTable.tsx`, `AdminAuditLogTable.tsx`, `LiveRosterTable.tsx`, `src/app/(admin)/admin/regularizations/page.tsx`, and `Navbar.tsx` (polling combined pending count).
  - Confirm `npm run test:run src/tests/breakRegularizationUi.test.tsx` GREEN (4/4 passing; plus 13/13 across all UI suites).

#### Step 12.5: Full Regression, Cross-Repo Check & CI Quality Verification
- [x] Run `npm run ci:quality` in `cb_hrm` (`db:verify-migrations && typecheck && lint && test:run && build` — 45/45 test files, 208/208 tests, 0 errors, 0 warnings) and `npm run db:verify-migrations && npm test -- src/tests/verifyMigrations.test.ts` in `cb_crm` (14 CRM migrations + 5/5 tests) — 100% pass.
- [x] Mark Phase 12 complete in `CONTEXT/current_state.md` and confirm live `cb_crm` DB remains completely unaffected by tests (`12` attendance rows, `0` break regularization rows).

#### Step 12.6: Regularization Modal UX, Exact-Change Audit Diffs & Admin Rejection Audit Logging (RED → GREEN — Decision 17)
- [x] **Migration (`20261208035000_audit_log_nullable_record_and_work_date`):**
  - Strictly `hrm_*`-scoped (`npm run db:verify-migrations` verified): made `hrm_attendance_audit_logs.attendanceRecordId` nullable (`ON DELETE SET NULL`) and added `workDate TEXT` + `@@index([workDate, createdAt])` so absent-day rejections (and future Leave audit entries) are stored in the same ledger.
- [x] **RED → GREEN Audit & UI Fixes:**
  - `src/components/attendance/DayDetailModal.tsx` & `src/components/admin/AttendanceEditModal.tsx`: Renamed Admin trigger and edit modal title to **`Regularize Attendance & Breaks`**, converted `DayDetailModal` to a single-column (`max-w-2xl`) vertical layout with taller summary cards (`p-4 min-h-[88px]`) and action buttons placed at the bottom (removing the right-side split column for both Admin and non-Admin views), preserved sub-minute ISO timestamps on untouched fields/breaks (`breaksModified` guard), and removed internal card/break-list scrollbars (`max-h-* overflow-y-auto`) across `DayDetailModal`, `AttendanceEditModal`, `EmployeeCalendarModal`, and `LiveRosterTable` audit modal so cards expand dynamically with content.
  - `src/lib/apiError.ts`, `src/components/admin/AdminRegularizationTable.tsx`, `src/components/admin/AdminBreakRegularizationTable.tsx`, `src/components/admin/AdminAuditLogTable.tsx`, & `src/components/admin/AdminDashboard.tsx`: Added `extractApiErrorMessage()` to safely render `{ code, message }` API errors as strings instead of crashing React.
  - `src/repository/adminAttendance.repository.ts`, `src/repository/regularization.repository.ts`, `src/repository/breakRegularization.repository.ts`, & `src/components/admin/AdminAuditLogTable.tsx`: Fixed `buildAttendanceAndBreakDiffs` to compare at IST minute granularity and match unchanged breaks across indices, stopped logging derived `Total Break Minutes` when break intervals changed, and logged transactional `REQUEST_REJECTION` entries (with mandatory `adminNotes` reason and `workDate`) on Admin rejection of both Attendance and Break regularization requests.
  - Verified with TDD unit/integration/UI suites (`src/tests/regularizationAuditLog.test.ts` + `src/tests/breakRegularizationUi.test.tsx`) and full `npm run ci:quality`.

---

## 16. Session Note (2026-12-08)
- **What was completed in this session (TDD, Decision 17):**
  - **Admin & Employee Calendar Card Layout (`DayDetailModal`, `AttendanceEditModal`, `EmployeeCalendarModal`, `LiveRosterTable`):** Renamed Admin regularization trigger and edit modal to **`Regularize Attendance & Breaks`**, increased summary card height (`p-4 min-h-[88px]`), moved all regularization action buttons (`Regularize Attendance & Breaks`, `Request Regularization`, `Request Break Regularization`) to the **bottom** of a single-column `max-w-2xl` card, and eliminated internal card/break-list scrollbars (`max-h-* overflow-y-auto`) so cards expand based on content across both Admin and non-Admin panels.
  - **Audit History Accuracy & Rejection Logging:** Prevented false-positive diffs caused by `datetime-local` sub-minute truncation (`AttendanceEditModal` preserves original ISO timestamps for untouched fields/breaks; `buildAttendanceAndBreakDiffs` compares at IST minute precision and matches unchanged breaks across indices), stopped storing derived `Total Break Minutes` rows when break intervals changed, added migration `20261208035000_audit_log_nullable_record_and_work_date` (nullable `attendanceRecordId` + `workDate`), and logged all Admin Attendance/Break rejections (`REQUEST_REJECTION`) with mandatory `reason` in `hrm_attendance_audit_logs` + `AdminAuditLogTable`.
  - **Structured API Error Fix:** Added `src/lib/apiError.ts` (`extractApiErrorMessage`) to prevent `{ code, message }` API error objects from crashing React in `AdminRegularizationTable` and sibling admin views.
  - **Docs Synchronized:** Updated `cb_hrm/CONTEXT/` (`decision_log.md`, `database_schema.md`, `current_state.md`, `test_scenarios.md`, `project_data.md`, `CLIENT_OPERATIONAL_GUIDE.md`) and `cb_crm/CONTEXT/database_schema.md`.
  - **Not changed in this session (deferred):** Role/permission gating for future `HR` access to `/admin/regularizations` (`adminId` already stores the exact actor `users.id` alongside `changedByRole`).

---

## 17. Phase 13: Leave & Leave Balance Audit Pipeline, `actorId` Rename & Granular CRM-Synced HRM RBAC (Full TDD Plan — Decision 18)

> [!IMPORTANT]
> **Cross-Repository Scope:** `cb_crm` owns and seeds the shared `permissions` / `role_permissions` catalog (`prisma/seed.ts`, `src/scripts/seedPermissionsOnly.ts`, `src/tests/hrmPermissionsSeed.test.ts`); `cb_hrm` owns `hrm_attendance_audit_logs`, leave/regularization audit pipelines, live RBAC guards, and SSR/UI visibility.

#### Root Cause & Requirements
1. **Leave & Leave Balance Audit Trail (`hrm_attendance_audit_logs`):** Leave approvals/rejections, manual Leave Balance adjustments, and Carry-Forward rollovers are not yet recorded in the immutable audit ledger; manual balance adjustments currently allow empty `notes` and do not capture the acting user ID.
2. **Actor Column Rename (`adminId` → `actorId`):** `hrm_attendance_audit_logs.adminId` was named when only `ADMIN` could perform regularizations; renaming to `actorId` aligns with non-`ADMIN` roles (e.g., future `HR`) carrying `changedByRole`.
3. **Granular Backend + Frontend RBAC:** Admin pages and APIs currently hardcode `role.code === 'ADMIN'` instead of reading CRM-managed `role_permissions`. Any user lacking a permission must neither see the feature in the UI nor be able to call its backend endpoints directly (`403 AUTH_FORBIDDEN`).
   - Reused permission: `attendance:edit` (direct edits + `/admin/regularizations` queue).
   - New CRM permissions: `attendance:audit-log`, `leave:manage-balances`, `leave:manage-types`, `leave:audit-log` (plus existing `attendance:view-all`, `leave:approve`).

#### Target Files
- **`cb_crm`:** `prisma/seed.ts`, `src/scripts/seedPermissionsOnly.ts`, `src/tests/hrmPermissionsSeed.test.ts`
- **`cb_hrm` Migration & Schema:** `prisma/schema.prisma`, `prisma/migrations/<timestamp>_rename_audit_admin_id_to_actor_id/migration.sql`
- **`cb_hrm` Backend RBAC & Services:** `src/service/permission.service.ts` (new), `src/lib/apiHelpers.ts`, `src/repository/adminAttendance.repository.ts`, `src/service/adminAttendance.service.ts`, `src/repository/regularization.repository.ts`, `src/repository/breakRegularization.repository.ts`, `src/repository/leave.repository.ts`, `src/service/leave.service.ts`, `src/repository/leaveBalance.repository.ts`, `src/service/leaveBalance.service.ts`, plus all `/api/admin/**` routes and `/api/users/me/permissions/route.ts`
- **`cb_hrm` Frontend & SSR Layouts:** `src/app/(admin)/layout.tsx`, `src/app/(portal)/layout.tsx`, `src/app/(admin)/admin/regularizations/page.tsx`, `src/app/(admin)/admin/leaves/page.tsx`, `src/app/(admin)/admin/attendance/page.tsx`, `src/components/layout/Navbar.tsx`, `src/components/admin/AdminDashboard.tsx`, `src/components/admin/AdminAuditLogTable.tsx`, `src/components/admin/LiveRosterTable.tsx`, `src/components/admin/EmployeeCalendarModal.tsx`, `src/components/attendance/AttendanceCalendar.tsx`, `src/components/attendance/DayDetailModal.tsx`, `src/components/leaves/AdminLeaveBalancesManager.tsx`
- **Test Files:** `cb_crm/src/tests/hrmPermissionsSeed.test.ts`; `cb_hrm/src/tests/leaveAuditLog.test.ts` (new), `cb_hrm/src/tests/rbacPermissions.test.ts` (new), `cb_hrm/src/tests/rbacUi.test.tsx` (new), plus updated `actorId` assertions across existing audit/migration tests.

---

### Phase 13 TDD Checklist

#### Step 13.1: CRM Permission Catalog Expansion (`cb_crm` — RED → GREEN)
- [x] **RED Test (`cb_crm/src/tests/hrmPermissionsSeed.test.ts`):**
  - Extend assertions to require all 9 HRM permissions (`attendance:mark`, `attendance:view-all`, `attendance:edit`, `attendance:audit-log`, `leave:request`, `leave:approve`, `leave:manage-balances`, `leave:manage-types`, `leave:audit-log`), verify `ADMIN` is granted all 9, and verify `BROKER` / `ACCOUNTANT` default `isGranted = false` for the 4 new admin/audit keys.
  - Run `npm test -- src/tests/hrmPermissionsSeed.test.ts` → Confirm RED.
- [x] **GREEN Implementation:**
  - Add `attendance:audit-log`, `leave:manage-balances`, `leave:manage-types`, and `leave:audit-log` to `cb_crm/prisma/seed.ts` and `cb_crm/src/scripts/seedPermissionsOnly.ts`.
  - Run `npx tsx src/scripts/seedPermissionsOnly.ts` against local DB and confirm `hrmPermissionsSeed.test.ts` GREEN.

#### Step 13.2: HRM-Only `adminId` → `actorId` Migration (`cb_hrm` — RED → GREEN)
- [x] **RED Test (`src/tests/verifyMigrations.test.ts` & `src/tests/regularizationAuditLog.test.ts`):**
  - Assert migration SQL executing `ALTER TABLE "hrm_attendance_audit_logs" RENAME COLUMN "adminId" TO "actorId"` passes `validateHrmMigrationSql()` and audit queries return `row.actorId` + `row.actor`.
  - Run targeted vitest → Confirm RED.
- [x] **GREEN Implementation:**
  - Author `hrm_*`-only migration renaming `adminId` → `actorId` (`ALTER TABLE "hrm_attendance_audit_logs" RENAME COLUMN "adminId" TO "actorId"`), update `prisma/schema.prisma` (`actorId`, `actor User @relation("ActorAuditLogs", ...)`), run `npm run db:migrate && npm run db:generate`.
  - Update `adminAttendance.repository.ts`, `regularization.repository.ts`, `breakRegularization.repository.ts`, `AdminAuditLogTable.tsx`, `LiveRosterTable.tsx`, and existing audit tests to use `actorId` / `actor`.

#### Step 13.3: Leave Request & Leave Balance Audit Log Pipeline (`cb_hrm` — RED → GREEN)
- [x] **RED Test (`src/tests/leaveAuditLog.test.ts`):**
  - Cover `TS-LV-AUD-001` (`approveLeaveRequest` writes `LEAVE` / `REQUEST_APPROVAL`; `rejectLeaveRequest` writes `LEAVE` / `REQUEST_REJECTION` with mandatory reason; blank/duplicate rejections write 0 audit rows).
  - Cover `TS-LV-AUD-002` (`adjustEmployeeLeaveBalance` rejects empty/whitespace `notes` with `400 LV_EMPTY_REASON`, logs `LEAVE_BALANCE` / `DIRECT_EDIT` on real numeric changes, skips spurious diff rows on unchanged no-op saves).
  - Cover `TS-LV-AUD-003` (`runCarryForwardRollover` logs `LEAVE_BALANCE` / `CARRY_FORWARD` only for rows where `carriedForwardDays` changed; second idempotent run writes 0 duplicate rows).
  - Run `npx vitest run src/tests/leaveAuditLog.test.ts` → Confirm RED.
- [x] **GREEN Implementation:**
  - Update `leave.repository.ts` & `leave.service.ts` (`approveLeaveInTransaction` & `rejectLeaveRequest`) to write `LEAVE` audit logs inside `prisma.$transaction`.
  - Update `leaveBalance.service.ts`, `leaveBalance.repository.ts`, `/api/admin/leave-balances/adjust/route.ts`, and `/api/admin/leave-balances/carry-forward/route.ts` to accept `actorId`, enforce mandatory `notes` on manual adjustments (`LV_EMPTY_REASON`), and write `LEAVE_BALANCE` audit rows only on actual value changes.
  - Update `AdminLeaveBalancesManager.tsx` to make adjustment reason/notes mandatory in UI.
  - Confirm `src/tests/leaveAuditLog.test.ts` GREEN.

#### Step 13.4: Live DB RBAC Service, Backend `requirePermission` Guards & Self-Action Safeguard (`cb_hrm` — RED → GREEN)
- [x] **RED Test (`src/tests/rbacPermissions.test.ts`):**
  - Cover `TS-RBAC-HRM-001`..`TS-RBAC-HRM-004` & `TS-RBAC-HRM-006`:
    - `attendance:edit` unlocks both `/api/admin/attendance/regularize` and `/api/admin/(break-)regularizations/**`; missing it returns `403`.
    - `leave:approve`, `leave:manage-balances`, `leave:manage-types` each strictly guard only their respective routes (`GET /api/leave-types` unaffected for employees).
    - `GET /api/admin/audit-logs` & `/api/admin/attendance/[id]/audit-logs` enforce `attendance:audit-log` vs `leave:audit-log` category scoping (`ALL` filters strictly to permitted categories; `403` when requesting unauthorized category or holding neither).
    - `GET /api/admin/dashboard` omits unpermitted roster/pending slices; non-`ADMIN` self-actions (`userId === actor.id` on approvals/rejections/adjustments) return `403 SELF_ACTION_FORBIDDEN`.
    - Immediate revocation on `role_permissions` update without re-login; IP restriction (`403 IP_RESTRICTED`) takes precedence over granted permissions.
  - Run `npx vitest run src/tests/rbacPermissions.test.ts` → Confirm RED.
- [x] **GREEN Implementation:**
  - Create `src/service/permission.service.ts` (`getUserPermissions`, `hasPermission`, `hasAnyPermission` reading `role_permissions` live with `ADMIN` bypass).
  - Add `requirePermission()` and `requireAnyPermission()` in `src/lib/apiHelpers.ts` (preserving `requireAuthenticatedUser()` IP checks).
  - Add `GET /api/users/me/permissions` and wire permission guards + self-action blocks across all `/api/admin/**` routes.
  - Confirm `src/tests/rbacPermissions.test.ts` GREEN.

#### Step 13.5: Frontend SSR/Client Permission Hiding & `/admin/leaves` Audit History Tab (`cb_hrm` — RED → GREEN)
- [x] **RED Test (`src/tests/rbacUi.test.tsx`):**
  - Cover `TS-LV-AUD-004` & `TS-RBAC-HRM-005`:
    - `Navbar` hides unpermitted links & pending badges; `(admin)/layout.tsx`, `/admin/regularizations`, and `/admin/leaves` hide unpermitted tabs and redirect when 0 page permissions are held.
    - `/admin/leaves` renders 4 permission-gated tabs (`Leave Requests`, `Leave Types`, `Employee Balances`, `Audit History`) and `Audit History` renders `LEAVE` + `LEAVE_BALANCE` filter pills and logs.
    - `LiveRosterTable` & `DayDetailModal` hide `[Regularize]` / `[Audit]` / `Regularize Attendance & Breaks` when lacking `attendance:edit` or `attendance:audit-log`.
  - Run `npx vitest run src/tests/rbacUi.test.tsx` → Confirm RED.
- [x] **GREEN Implementation:**
  - Pass SSR `grantedPermissions` through `(admin)/layout.tsx`, `(portal)/layout.tsx`, `Navbar.tsx`, `/admin/regularizations/page.tsx`, `/admin/leaves/page.tsx`, `/admin/attendance/page.tsx`, `AdminDashboard.tsx`, `LiveRosterTable.tsx`, `EmployeeCalendarModal.tsx`, `AttendanceCalendar.tsx`, `DayDetailModal.tsx`, and `AdminAuditLogTable.tsx` (supporting scoped categories `ATTENDANCE_ALL` vs `LEAVE_ALL`).
  - Confirm `src/tests/rbacUi.test.tsx` GREEN.

#### Step 13.6: Full Cross-Repo Verification & Docs Sign-Off
- [x] Run `npm run ci:quality` in `cb_hrm` (`db:verify-migrations && typecheck && lint && test:run && build`) and `npm run db:verify-migrations && npm run typecheck && npm test -- src/tests/hrmPermissionsSeed.test.ts src/tests/verifyMigrations.test.ts` in `cb_crm`.
- [x] Mark Phase 13 complete in `cb_hrm/CONTEXT/current_state.md` and `cb_crm/CONTEXT/current_state.md`.

---

## 18. Phase 14: Admin Dashboard Live Working/Present Metrics & Timeline Tooltip Fix (TDD — Decision 19)

#### Target Files
- `src/service/adminAttendance.service.ts` — Compute `workingCount`, `presentTodayCount`, `ANOMALY_STALE`-inclusive `donut.presentCount`, strict `currentlyWorkingAliases` (`WORKING` only), `presentTodayEntries` (with punch-in/out & net shift duration), and `totalBreaksSummary` (strictly `entry.breaks.length > 0`).
- `src/components/admin/AdminDashboard.tsx` & `src/components/admin/LiveRosterTable.tsx` — Rename KPI #1 to **`Working`**, replace KPI #5 with **`Present Today`**, rename Row 2 card to **`Currently Working`**, convert Row 3 into symmetric side-by-side **`Present Today`** + **`Daily Break Summary`** tables, and add silent 3s visible + `focus`/`visibilitychange` polling (`TS-ADM-POLL-001`).
- `src/components/attendance/ShiftTimelineBar.tsx` — Render hover tooltips via `document.body` `createPortal` (`position: fixed`, `hoveredSegId` state), removing `space-y-1` and duplicate `title` attributes.
- `src/tests/adminAttendance.test.ts`, `src/tests/adminDashboardUi.test.tsx` — Unit & component tests (RED → GREEN).

#### Phase 14 TDD Checklist
- [x] **Step 14.1 (RED):** Add/update failing tests in `src/tests/adminAttendance.test.ts`, `src/tests/adminDashboardUi.test.tsx`, and `src/tests/attendanceCalendarUi.test.tsx` covering `TS-ADM-DASH-001` (`Working` vs `Present Today`, Donut `ANOMALY_STALE`, `Currently Working` strict filter, symmetric `Present Today` & `Daily Break Summary` tables) and `TS-ADM-TL-JITTER-001` (portal tooltip rendering + boundary hover stability).
- [x] **Step 14.2 (GREEN):** Implement backend snapshot metrics in `adminAttendance.service.ts`, UI updates in `AdminDashboard.tsx`, and portal tooltip fix in `ShiftTimelineBar.tsx`.
- [x] **Step 14.3 (Verify & Sign-Off):** Run `npm run ci:quality` (`db:verify-migrations && typecheck && lint && test:run && build`) and add final Session Note at the end of `CONTEXT/current_state.md`.

---

## 19. Session Note (2026-12-08 — Phase 14: Admin Dashboard Live Metrics, Near Real-Time Polling & Timeline Hover Fix)
- **What was completed in this session (TDD — Decision 19):**
  - **Strict `Working` & `Present Today` Metrics (`src/service/adminAttendance.service.ts`):**
    - Separated `kpis.workingCount` and `currentlyWorkingAliases` strictly to `liveState === 'WORKING'` (`IN_PROGRESS` and not on break; excludes `ON_BREAK` and punched-out shifts).
    - Added `kpis.presentTodayCount`, `presentTodayEntries`, and updated the Donut `Present` count to include all real punch-ins (`IN_PROGRESS`, `P`, `HD`, and `ANOMALY_STALE`) while excluding synthetic `LV`, `WO`, and `A` rows.
    - Kept `totalBreaksSummary` (`Daily Break Summary`) strictly scoped to employees who actually took at least one break (`entry.breaks.length > 0`), avoiding duplication of zero-break agents shown in `Present Today`.
  - **Admin Dashboard Redesign, Near Real-Time Refresh & `< 1000px` Navbar Hamburger (`src/components/admin/AdminDashboard.tsx`, `src/components/admin/LiveRosterTable.tsx`, `src/components/layout/Navbar.tsx`):**
    - Renamed Top KPI Card #1 to **`Working`**, replaced `Stale / Anomaly` (KPI Card #5) with **`Present Today`**, and renamed the Row 2 middle card to **`Currently Working`**.
    - Replaced Row 3 with a symmetric side-by-side (`lg:grid-cols-2`) pair of 3-column tables: **`Present Today`** (`Agent`, `Status`, `Shift Time` with duration above `punchIn → punchOut`/`Live`/`Stale`) and **`Daily Break Summary`** (`Agent`, `No. of Breaks`, `Total Duration`).
    - Replaced the `30s` polling interval on `/dashboard` and added background auto-refresh to `/admin/attendance` (`LiveRosterTable`) using silent **3-second (`3000ms`) visible polling** plus instant `focus`/`visibilitychange` refresh (no loading-spinner flicker during background updates).
    - Updated `Navbar.tsx` to collapse desktop page links below `1000px` (`hidden min-[1000px]:flex`) and render a `min-[1000px]:hidden` hamburger menu + slide-down drawer containing **only** the signed-in user's permitted page links (`[Open CRM]` and `UserAvatarDropdown` remain in the header bar).
  - **Timeline Boundary Hover Jitter Fix (`src/components/attendance/ShiftTimelineBar.tsx`):**
    - Replaced inline `bottom-full` + `space-y-1` tooltip and native `title` attribute with a `document.body` `createPortal` tooltip (`position: fixed`, viewport-edge flip, `hoveredSegId` state), eliminating scroll-container overflow/row reflow and 1s-tick hover flicker inside `LiveRosterTable`.
  - **Docs & Verification:** Synchronized `CONTEXT/project_data.md`, `CONTEXT/CLIENT_OPERATIONAL_GUIDE.md`, `CONTEXT/test_scenarios.md`, `CONTEXT/decision_log.md`, and `CONTEXT/current_state.md`; verified with `src/tests/adminAttendance.test.ts`, `src/tests/adminDashboardUi.test.tsx`, `src/tests/attendanceCalendarUi.test.tsx`, and full `npm run ci:quality`.
- **Not changed / deferred:** No database migrations were required (`cb_hrm` stays at 6 strictly `hrm_*`-scoped migrations).

---

## 20. Phase 15: Total Shift Time (`grossMinutes`) Status Evaluation, Total-Time UI Alignment & One-Time Backfill Migration (TDD — Decision 20)

#### Root Cause
Attendance status calculation (`P` $\ge 450\text{m}$, `HD` $\ge 300\text{m}$, `A` $< 300\text{m}$) and UI work-duration displays previously deducted break minutes (`netWorkMinutes`) instead of using **total shift time (`grossMinutes` = working + breaks)**. Policy requires evaluating all statuses and displaying Work Time / Shift Time across both Admin and Employee UIs using total shift time (while retaining the `/admin/attendance` header **`Work Time`** and existing `netWorkMinutes` DB column), plus recalculating existing completed DB rows cleanly once via Prisma migration.

#### Target Files
- **Backend Calculation:**
  - `src/lib/dateUtils.ts` — Update `evaluateAttendanceStatus(totalShiftMinutes)` doc/parameter to reflect total shift minutes (`grossMinutes`) with identical thresholds (`>= 450` → `'P'`, `>= 300` → `'HD'`, `< 300` → `'A'`).
  - `src/service/attendance.service.ts` — Pass `grossMinutes` to `evaluateAttendanceStatus()` in both `punchOut()` paths (open-break auto-close & standard punch-out) while continuing to store `grossMinutes`, `totalBreakMinutes`, and `netWorkMinutes`.
  - `src/service/adminAttendance.service.ts` — Pass `grossMinutes` to `evaluateAttendanceStatus()` in `prepareRegularizationTx()`, and include `grossMinutes` in `presentTodayEntries` for `AdminDashboard`.
  - `src/repository/breakRegularization.repository.ts` — In `approveBreakRegularizationInTransaction()`, continue updating `totalBreakMinutes` & `newNetWorkMinutes`, and evaluate `newStatus` strictly from `beforeAtt.grossMinutes` (when `hasPunchOut` and `status` in `['P', 'HD', 'A']`).
- **Frontend Total-Time UI Views:**
  - `src/components/admin/LiveRosterTable.tsx` — Keep `Work Time` table header intact; update `computeWorkSeconds()` to return total span seconds (`grossSeconds` / `att.grossMinutes * 60`, keeping `0` for `LV`/`WO`, without subtracting breaks).
  - `src/components/admin/AdminDashboard.tsx` — Update `computePresentShiftSeconds()` to return total shift span (`grossSecs` for live/closed, `grossMinutes` fallback for `ANOMALY_STALE`) instead of subtracting breaks.
  - `src/components/attendance/AttendanceCalendar.tsx` — Switch summary card to `Total Work Hours` using `calendarData.summary.totalGrossMinutes` and day-cell duration badge to `(day.grossMinutes / 60).toFixed(1)h`.
  - `src/components/attendance/PunchCard.tsx` — Display total shift time in the bottom summary bar (`Work Time:` = gross span without subtracting breaks).
  - `src/components/attendance/DayDetailModal.tsx` — Update third metric card to display total `Work Time` (`grossSeconds` / `grossMinutes`) without break subtraction alongside `Gross Duration` and `Total Breaks`.
- **One-Time SQL Backfill Migration:**
  - `prisma/migrations/<timestamp>_backfill_status_from_gross_minutes/migration.sql` — Strictly `hrm_*`-scoped `UPDATE "hrm_attendance_records"` recalculating `"status"` from `"grossMinutes"` where `"status" IN ('P', 'HD', 'A') AND "lastPunchOut" IS NOT NULL` (including all `isRegularized = true` rows; excluding `IN_PROGRESS`, `LV`, `WO`, `ANOMALY_STALE`).
- **Affected & New Test Suites (Must Update Existing Break-Deducted Assertions + Add New Edge Cases):**
  - `src/tests/attendance.test.ts` — Update `TS-CALC-001..003` + add boundary & break-heavy edge cases (`gross = 470, break = 40 -> P`, `gross = 450 -> P`, `gross = 449 -> HD`, `gross = 320, break = 40 -> HD`, `gross = 300 -> HD`, `gross = 299 -> A`).
  - `src/tests/break.test.ts` — Assert `punchOut` evaluates status using `grossMinutes` even when cumulative breaks bring `netWorkMinutes` below threshold (`TS-CALC-001/002`), while `totalBreakMinutes` & `netWorkMinutes` remain accurate.
  - `src/tests/regularization.test.ts`, `src/tests/adminAttendance.test.ts`, `src/tests/breakRegularization.test.ts` — Assert `TS-CALC-004` (direct/request attendance regularization evaluates from `grossMinutes`; break regularization does not downgrade `P -> HD` when `grossMinutes >= 450` and `net < 450`), plus `getAdminDashboardData()` `presentTodayEntries` exposes `grossMinutes`.
  - `src/tests/adminAttendanceUi.test.tsx`, `src/tests/adminDashboardUi.test.tsx`, `src/tests/attendanceCalendarUi.test.tsx`, `src/tests/punchCardUi.test.tsx` — Update existing assertions & add `TS-TOT-UI-001` tests covering total shift time rendering across `LiveRosterTable` (`Work Time` heading + gross value including live `ON_BREAK`), `AdminDashboard` (`Shift Time` without break subtraction + `ANOMALY_STALE` `grossMinutes` fallback), `AttendanceCalendar` (`totalGrossMinutes` + cell hours pill), `PunchCard`, and `DayDetailModal`.
  - `src/tests/verifyMigrations.test.ts` & DB migration backfill test (`src/tests/backfillGrossStatus.test.ts`) — Verify `TS-MIG-BACKFILL-001`: `validateHrmMigrationSql()` passes the new migration and running the SQL backfill against test DB rows upgrades `HD -> P` / `A -> HD` (including `isRegularized = true` rows) while leaving `IN_PROGRESS`, `ANOMALY_STALE`, `LV`, and `WO` untouched.

#### Phase 15 TDD Checklist
- [x] **Step 15.1 (RED — Backend Status & Migration Backfill Tests):**
  - Update `src/tests/attendance.test.ts`, `src/tests/break.test.ts`, `src/tests/adminAttendance.test.ts`, `src/tests/breakRegularization.test.ts` with `TS-CALC-001..004` total-time & boundary assertions, and add `src/tests/backfillGrossStatus.test.ts` (`TS-MIG-BACKFILL-001`).
  - Run `vitest run src/tests/attendance.test.ts src/tests/break.test.ts src/tests/adminAttendance.test.ts src/tests/breakRegularization.test.ts src/tests/backfillGrossStatus.test.ts` → Confirmed RED (`5 failed files`, `7 failed tests`).
- [x] **Step 15.2 (GREEN — Backend Logic & Prisma SQL Backfill Migration):**
  - Update `evaluateAttendanceStatus()` in `src/lib/dateUtils.ts`, both `punchOut()` paths in `src/service/attendance.service.ts`, `prepareRegularizationTx()` + `presentTodayEntries` in `src/service/adminAttendance.service.ts`, and `approveBreakRegularizationInTransaction()` in `src/repository/breakRegularization.repository.ts`.
  - Create `prisma/migrations/20261211035000_backfill_status_from_gross_minutes/migration.sql` and verify `npm run db:verify-migrations` (7 HRM migration files) + migration deployment on `cb_hrm_test`.
  - Re-run targeted backend + migration tests (`6 passed files`, `37 passed tests`) → Confirmed GREEN.
- [x] **Step 15.3 (RED — Frontend Total-Time UI Tests):**
  - Update/extend `src/tests/adminAttendanceUi.test.tsx`, `src/tests/adminDashboardUi.test.tsx`, `src/tests/attendanceCalendarUi.test.tsx`, `src/tests/punchCardUi.test.tsx` asserting `TS-TOT-UI-001`.
  - Run `vitest run src/tests/adminAttendanceUi.test.tsx src/tests/adminDashboardUi.test.tsx src/tests/attendanceCalendarUi.test.tsx src/tests/punchCardUi.test.tsx` → Confirmed RED (`4 failed files`, `5 failed tests`).
- [x] **Step 15.4 (GREEN — Frontend Total-Time Alignment):**
  - Update `LiveRosterTable.tsx` (`Work Time` header preserved), `AdminDashboard.tsx`, `AttendanceCalendar.tsx`, `PunchCard.tsx`, and `DayDetailModal.tsx` to render total shift time.
  - Re-run targeted UI tests (`4 passed files`, `13 passed tests`) → Confirmed GREEN.
- [x] **Step 15.5 (Full Regression, Quality Gate & Session Note):**
  - Run `db:verify-migrations`, `typecheck`, `lint`, `build`, and `npm run test:run` (`49/49` files, `237/237` tests passed, `0` errors).
  - Mark Phase 15 complete in `CONTEXT/current_state.md` and add Session Note at the end.

---

## 21. Session Note (2026-12-11 — Phase 15: Total Shift Time Status Evaluation, UI Alignment & Backfill Migration)
- **What was completed in this session (strict TDD — Decision 20):**
  - **Documentation & Planning Sync:** Added Decision 20 (`CONTEXT/decision_log.md`), updated `BR-ATT-001`/`BR-ATT-002` and UI/ops guides (`CONTEXT/project_data.md`, `CONTEXT/TECHNICAL_ARCHITECTURE.md`, `CONTEXT/CLIENT_OPERATIONAL_GUIDE.md`, `CONTEXT/database_schema.md`), updated `TS-CALC-001..004`/`TS-ADM-DASH-001`/`TS-ADM-TL-001` and added `TS-TOT-UI-001` + `TS-MIG-BACKFILL-001` (`CONTEXT/test_scenarios.md`), and planned/executed Phase 15 (`CONTEXT/current_state.md`).
  - **Backend Total Shift Time Evaluation (`grossMinutes`):**
    - Updated `evaluateAttendanceStatus(totalShiftMinutes)` in `src/lib/dateUtils.ts` (preserving `>= 450` → `P`, `>= 300` → `HD`, `< 300` → `A`).
    - Switched both `punchOut()` paths (`src/service/attendance.service.ts`), `prepareRegularizationTx()` + `presentTodayEntries` (`src/service/adminAttendance.service.ts`), and `approveBreakRegularizationInTransaction()` (`src/repository/breakRegularization.repository.ts`) to evaluate status on `grossMinutes` while still computing and persisting `totalBreakMinutes` and `netWorkMinutes`.
  - **One-Time Prisma SQL Backfill Migration:**
    - Added `prisma/migrations/20261211035000_backfill_status_from_gross_minutes/migration.sql` (strictly `hrm_*`-scoped `UPDATE "hrm_attendance_records"` for `"status" IN ('P', 'HD', 'A') AND "lastPunchOut" IS NOT NULL`, including `isRegularized = true` rows, leaving `IN_PROGRESS`, `ANOMALY_STALE`, `LV`, and `WO` untouched) so it executes automatically once via Railway's `npx prisma migrate deploy` with zero Start Command changes.
  - **Total-Time UI Alignment:**
    - `/admin/attendance` (`src/components/admin/LiveRosterTable.tsx`): Kept **`Work Time`** heading intact and updated `computeWorkSeconds()` to display total shift time (`grossSeconds` / `grossMinutes`).
    - `/dashboard` (`src/components/admin/AdminDashboard.tsx`): Updated `computePresentShiftSeconds()` to display total shift time (with `grossMinutes` fallback on `ANOMALY_STALE`).
    - Calendar, PunchCard & DayDetailModal (`AttendanceCalendar.tsx`, `PunchCard.tsx`, `DayDetailModal.tsx`): Updated live timers, `Total Work Time` / `Work Time`, `Total Work Hours` (`totalGrossMinutes`), and calendar day cells (`(day.grossMinutes / 60).toFixed(1)h`) to reflect total shift time without deducting breaks.
  - **Verification:** `npm run db:verify-migrations` (`7` HRM migrations), `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run test:run` (`49/49` test files, `237/237` tests) all passed with 0 errors.
