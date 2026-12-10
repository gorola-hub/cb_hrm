# Architecture & Design Decisions Log: Capital Bridge HRM

This document records all authoritative architectural, infrastructural, and design decisions for **Capital Bridge HRM (CB HRM)**. Every technical decision includes context, rationale, trade-offs, and consequences.

---

### Decision 1: Standalone Next.js 16 Repository vs Monorepo Refactor

**Date:** 2026-10-20  
**Status:** Accepted  

#### Context
Capital Bridge CRM is a mature production application with 29 completed engineering phases, active freight brokerage operations, and rigorous CI/CD pipelines. We evaluated whether to convert `cb_crm` into a Turborepo/Nx monorepo encompassing both CRM and HRM, or maintain `cb_hrm` as an independent standalone Next.js 16 repository.

#### Decision
Deploy **`cb_hrm` as a standalone Next.js 16 repository** completely decoupled from `cb_crm`'s codebase.

#### Rationale
1. **Zero Production Risk to Freight Core:** Monorepo migrations require moving files, refactoring import paths, restructuring root configurations, and risking subtle regressions in CRM's mission-critical load dispatch and invoicing engines.
2. **Independent Deployment Lifecycles:** HRM UI polish, shift updates, or attendance bugfixes can be deployed independently without triggering CRM builds or risking freight brokerage downtime.
3. **Clean Domain Separation:** US freight brokerage logic (USD financials, factoring, US Central Time) is kept physically separated from Indian HR operations (IST timezone, punch-in/out, night-shift rules).

#### Consequences
- Code sharing across apps is managed via shared schema definitions and common architectural conventions rather than internal workspace npm packages.
- Both repositories must maintain their own CI/CD workflows and dependencies.

---

### Decision 2: Single Shared PostgreSQL Instance with Central User Master

**Date:** 2026-10-20  
**Status:** Accepted  

#### Context
Employees working in CRM need to punch in and manage attendance in HRM. We had to decide whether HRM should maintain its own independent database and sync users via webhooks/ETL, or connect directly to CRM's PostgreSQL instance.

#### Decision
Both applications connect to the **same single PostgreSQL database instance** (`cb_crm`), with CRM acting as the **sole authority and master for user identity**.

#### Rationale
1. **Instant Access & Zero Double-Onboarding:** As soon as an employee is created in CRM, they can immediately log in to HRM.
2. **Instant Deactivation:** If an employee is marked inactive (`isActive = false`) in CRM, their access to both CRM and HRM is revoked instantaneously with zero sync lag.
3. **Foreign Key Integrity:** `hrm_attendance_records`, `hrm_employee_shifts`, and `hrm_leave_requests` have real database foreign keys pointing directly to `users.id`.

#### Consequences
- HRM must treat CRM-owned tables (`users`, `roles`, `designations`, `permissions`) as strictly **read-only**.
- HRM's Prisma migrations must be strictly isolated to `hrm_*` tables to avoid interfering with CRM tables.

---

### Decision 3: Indian Standard Time (IST) Calendar-Date Anchoring for Night Shifts

**Date:** 2026-10-21  
**Status:** Accepted  

#### Context
Capital Bridge operates US freight brokerage hours from India. Standard shifts start between 17:00 and 19:30 IST and end between 01:30 and 04:00 IST the following morning. Traditional systems that record attendance by clock-out timestamp mistakenly record hours on the next day, creating confusing reporting splits and erroneous absence records.

#### Decision
The business date (`workDate`) of any shift is **permanently anchored to the IST calendar date on which the first punch-in occurs**.

#### Rationale
- An employee punching in at 18:50 IST on October 31 and punching out at 03:30 IST on November 1 has their entire shift recorded under `workDate = "2026-10-31"`.
- November 1 remains completely clean, ready for their next scheduled shift that evening.
- Eliminates midnight timezone split bugs and produces accurate monthly payroll metrics.

#### Consequences
- All daily roster queries, calendar grids, and attendance filters must query by `workDate` string rather than UTC timestamp intervals.

---

### Decision 4: Unlimited Break Engine via Dedicated Break Records

**Date:** 2026-10-22  
**Status:** Accepted  

#### Context
Rigid attendance systems enforce fixed break schedules (e.g., exactly two 15-minute breaks and one 30-minute lunch). Freight brokers often face unpredictable logistics emergencies, customer calls, or carrier issues requiring flexible, spontaneous breaks.

#### Decision
Implement an **unlimited break tracking model** where every break is stored as a distinct `BreakRecord` associated with the daily `AttendanceRecord`.

#### Rationale
- Allows employees to take as many breaks as needed throughout the night.
- Net working time is accurately computed on punch-out by subtracting the sum of all break durations from gross elapsed time.
- Gives operations managers full visibility into break patterns without imposing counterproductive software restrictions.

#### Consequences
- Requires an interactive Finite State Machine (FSM): `IDLE` $\rightarrow$ `WORKING` $\leftrightarrow$ `ON_BREAK` $\rightarrow$ `COMPLETED`.
- Punching out while actively on break must automatically close the open break record at the punch-out timestamp.

---

### Decision 5: HMAC-SHA256 Short-Lived JWT for HRM-to-CRM Single Sign-On (SSO)

**Date:** 2026-10-23  
**Status:** Accepted  

#### Context
HRM serves as the operational front-door where employees start their shift. Once punched in, brokers need to open the CRM without being forced to type their email and password a second time.

#### Decision
Implement a **60-second HMAC-SHA256 signed JWT handshake**:
1. Employee clicks `[Open CRM]` in HRM.
2. HRM signs a payload `{ userId, email, exp, iss: "capital-bridge-hrm" }` with `SHARED_SSO_SECRET`.
3. Opens CRM at `/api/auth/sso?token=<jwt>`.
4. CRM verifies token signature, checks expiration, confirms user is active, sets the NextAuth session cookie, and redirects to `/dashboard`.

#### Rationale
- Zero friction for freight brokers starting their work shift.
- 60-second validity window prevents replay attacks.
- Simple, cryptographically secure, and requires no external OAuth provider or complex federation infrastructure.

#### Consequences
- `SHARED_SSO_SECRET` must be synchronized in `.env` across both `cb_crm` and `cb_hrm`.
- CRM requires a lightweight `/api/auth/sso` route handler.

---

### Decision 6: Port Isolation for Local Development (Port 3001 for HRM, 3000 for CRM)

**Date:** 2026-10-24  
**Status:** Accepted  

#### Context
Developers will frequently run both CB CRM and CB HRM locally on the same development workstation. Next.js defaults to port `3000`, causing port conflicts if both apps are booted.

#### Decision
Pin **CB HRM to port 3001** via `package.json` scripts:
`"dev": "next dev -p 3001"`, `"start": "next start -p 3001"`.

#### Rationale
- Guarantees immediate zero-conflict local development side-by-side with CB CRM (`http://localhost:3000`).

---

### Decision 7: Railway Multi-Service Deployment (Same Project, Separate Web Service)

**Date:** 2026-10-25  
**Status:** Accepted  

#### Context
We considered deploying HRM to Vercel, a VPS, or an independent Railway project. 

#### Decision
Deploy `cb_hrm` as a **new Web Service inside the existing "Capital Bridge" Railway Project** that already hosts `cb_crm` and `cb_crm_db`.

#### Rationale
1. **Private Network Database Connection:** HRM connects to PostgreSQL via Railway's private DNS (`cb_crm_db.railway.internal:5432`), guaranteeing zero public network egress fees and sub-millisecond query latency.
2. **Targeted Deployments via CLI:** GitHub Actions uses `npx @railway/cli@latest up --ci --service "cb_hrm"`, ensuring deployments to HRM never touch or trigger builds in CRM.
3. **Consolidated Billing & Monitoring:** All Capital Bridge production infrastructure remains under one unified Railway dashboard.

---

### Decision 8: Automated Stale Shift Anomaly Marking after 16 Hours *(Updated by Decision 14)*

**Date:** 2026-10-26  
**Status:** Superseded by Decision 14 (`shiftEnd + 3h` dynamic threshold)  

#### Context
If an employee forgets to punch out at the end of their shift, unconstrained timers would continue accumulating hours indefinitely, resulting in 40+ hour phantom shifts and corrupting attendance analytics.

#### Decision
Any attendance record remaining in `IN_PROGRESS` or `ON_BREAK` for greater than **16 continuous hours** from `firstPunchIn` is automatically marked with status `ANOMALY_STALE`, stops live timer accumulation, and flags the record for Administrator Regularization.

#### Rationale
- Protects payroll data integrity while preserving the original punch-in timestamp for administrative correction.

---

### Decision 9: Resolution of User Model Schema Discrepancy

**Date:** 2026-10-27  
**Status:** Accepted  

#### Context
Early drafts of HRM technical specifications included `systemRole String` directly on `model User`. Inspection of the live `cb_crm` database revealed that `users` has no `systemRole` column; roles are managed via `roleId` referencing `roles.id`.

#### Decision
Remove `systemRole` from HRM's `model User` in `schema.prisma`. Fetch the user's role code via relation join `user.role.code`.

#### Rationale
- Prevents PostgreSQL runtime errors (`column users.systemRole does not exist`) and maintains 100% schema consistency with CRM.

---

### Decision 10: Dynamic Leave Types, Per-Employee Balances, Shift Code Strings & Symmetric Migration Safeguards

**Date:** 2026-11-25  
**Status:** Accepted  

#### Context
Early schema specifications modeled `LeaveType` (`CASUAL`, `SICK`, `PRIVILEGED`) and `ShiftCode` (`SHIFT_1700`–`SHIFT_1930`) as PostgreSQL enums and omitted per-employee leave balance storage and `ANOMALY_STALE` from `AttendanceStatus`. Additionally, both `cb_hrm` and `cb_crm` share the `public` schema in PostgreSQL (`cb_crm`), so running raw `prisma migrate dev` against the shared DB risks drift detection on the companion app's tables.

#### Decision
1. Replace the `LeaveType` enum with dynamic `hrm_leave_types` and `hrm_leave_balances` tables (`entitledDays`, `carriedForwardDays`, `adjustedDays`) so Admins can add/disable leave types, customize per-employee quotas, and run idempotent carry-forward rollovers with zero database migrations.
2. Convert `hrm_shifts.code` from `ShiftCode` enum to `String @unique` so Phase 9 Shift Master can define arbitrary shift schedules without migrations.
3. Keep `AttendanceStatus` and `LeaveStatus` as enums (fixed workflow FSMs) while adding missing `ANOMALY_STALE` to `AttendanceStatus`.
4. Enforce shared-DB isolation in code across both repositories (**HRM Phase 7.5** & **CRM Phase 32**) via `scripts/verify-*-migrations.mjs` wired into `ci:quality` and `db:migrate` (`prisma migrate deploy` only, with no `migrate dev` script exposed).

#### Rationale
- Eliminates database migrations for HR policy changes (leave types, quotas, carry-forward, shifts).
- Prevents accidental cross-app DDL mutations on shared PostgreSQL tables in CI and local development.

---

### Decision 11: Monthly Paid Leave Accrual (+1/Month), 3-Month Joining Cutoff, Leave-Month Projection & Missing Joining Date Guard

**Date:** 2026-11-28  
**Status:** Accepted (Refines Decision 10 Leave Allocation Policy)

#### Context
Upfront annual entitlements provisioned at the start of the year (`CASUAL 12`, `SICK 12`, `PRIVILEGED 15`) did not match Capital Bridge operational policy. Employees only use **Paid Leave (`PAID`)**, earned incrementally at **`+1` day on the 1st of each eligible month** after completing a **3-month post-joining waiting period**, with eligibility governed by `users.dateOfJoining` managed in CRM (`<= 15th` vs `> 15th` cutoff rule). Employees also needed the ability to apply across month boundaries (e.g., `Nov 29 – Dec 1` using December's upcoming `+1` credit) while deducting approved/pending days immediately, and Administrators needed an inline **Edit** UI on leave type cards to toggle year-end carry-forward.

#### Decision
1. **Single Seeded Paid Leave (`PAID`):** Remove `CASUAL`, `SICK`, and `PRIVILEGED` from active seed and database; seed only `PAID` (`Paid Leave`, `isPaid: true`, `allowCarryForward: false` by default, configurable via Admin Edit UI).
2. **Read-Only `users.dateOfJoining` Sparse Mirror:** Map CRM's existing nullable `users.dateOfJoining DateTime?` column (added by CRM migration `20260731200500_add_user_employee_fields`) onto HRM's read-only `User` model with **zero HRM migrations** (`prisma generate` only).
3. **Monthly +1 Accrual & 3-Month + 15th-Cutoff Formula (IST):**
   - **Joined on or before the 15th** (`day <= 15`): the joining month counts as Month 1 of the 3-month waiting period; Paid Leave accrues `+1`/month starting on the 1st of `joiningMonth + 3` (e.g., Nov 1–15 → waiting Nov, Dec, Jan → starts Feb 1).
   - **Joined after the 15th** (`day > 15`): the joining month does not count as Month 1; Paid Leave accrues `+1`/month starting on the 1st of `joiningMonth + 4` (e.g., Nov 16–30 → waiting Dec, Jan, Feb → starts Mar 1).
   - Within an eligible calendar year, accrued entitlement through month `M` equals the number of eligible months `[1..M]` in that year (`0..12`).
4. **Leave-Month Balance Evaluation (`asOfMonth`):** Display earned balance on `/leaves` as of today's IST month, while leave submission and approval evaluate earned Paid Leave up to the requested leave's end-date month per calendar year segment so boundary spans (e.g., `Nov 29 – Dec 1`) succeed when the upcoming 1st-of-month credit covers them; approved and pending days reserve/deduct immediately and cancel restores them.
5. **Missing `dateOfJoining = null` Safety Guard:** If CRM has not populated `users.dateOfJoining`, accrued Paid Leave safely defaults to `0` (`hasJoiningDate = false`) and `/leaves` displays a notice instructing the employee to contact an Administrator to add their joining date in CRM.
6. **Admin Edit & Carry-Forward Toggle:** Expose an **Edit** modal on `AdminLeaveTypesManager` to toggle `allowCarryForward` / `maxCarryForwardDays` and keep manual per-employee `adjustedDays` (+/-) in `AdminLeaveBalancesManager`.

#### Rationale
- Eliminates unearned upfront annual leave consumption for recent hires and aligns leave tracking strictly with CRM's single source of truth for employee onboarding dates.
- Avoids any schema duplication or destructive migration across the shared `cb_crm` PostgreSQL database.

---

### Decision 12: Financial Year Leave Cycle (`April 1 – March 31`) Using Starting-Year Integer Key

**Date:** 2026-12-01  
**Status:** Accepted (Updates Decision 11 Year Boundary)

#### Context
Paid Leave accrual, leave deduction bucketing, and year-end carry-forward rollover originally used calendar year (`January 1 – December 31`). Capital Bridge operates its annual leave cycle on an **April 1 – March 31 Financial Year** (e.g., `FY 2026–27` spans `2026-04-01` through `2027-03-31`). Shifting `hrm_leave_balances.year` to a string or altering table keys would require a migration and break numeric year rollovers.

#### Decision
1. **Zero-Migration FY Integer Mapping (`fyStartYear`):** Keep `hrm_leave_balances.year Int` unchanged, storing the **Financial Year's starting calendar year** (`2026` = `FY 2026–27` covering `2026-04-01` to `2027-03-31`; `2027` = `FY 2027–28` covering `2027-04-01` to `2028-03-31`).
2. **IST Financial Year Helpers (`src/lib/dateUtils.ts`):** Add `getISTFinancialYear`, `getISTFinancialYearMonth` (`1=Apr ... 9=Dec, 10=Jan, 11=Feb, 12=Mar`), `getFinancialYearForCalendarMonth`, `getFinancialYearDateRange`, and `formatFinancialYearLabel` (`FY YYYY–YY`), and iterate `calculateMonthlyAccruedPaidLeaves` over the 12 ordered Financial Year months (`Apr..Mar`).
3. **FY Request & Rollover Boundaries:** Query active leave requests (`findActiveUserLeaveRequestsForYear`) across `${fyStartYear}-04-01 .. ${fyStartYear + 1}-03-31`, bucket multi-day spans in `enumerateWeekdayDetailsByYear` by Financial Year (`Mar 30 – Apr 2` splits between `FY 2026–27` and `FY 2027–28`), and default API routes, `prisma/seed.ts`, and `AdminLeaveBalancesManager` (`FY 2026–27 → FY 2027–28`) to the current IST Financial Year.

#### Rationale
- Matches company HR/accounting policy (`Apr–Mar`) cleanly with zero Prisma schema changes or migrations.
- Prevents recent Q4 hires (e.g., joined Nov 15 → eligible Feb 1) from losing Feb–Mar accrual capacity at Dec 31 inside their active Financial Year.

---

### Decision 13: Role-Scoped Admin Dashboard, Attendance Isolation & Shift Exclusion (`BROKER` + `ACCOUNTANT` Only)

**Date:** 2026-12-07  
**Status:** Accepted  

#### Context
Administrators (`ADMIN`) do not record personal attendance, breaks, or shifts in Capital Bridge HRM. Previously, `/dashboard` rendered `PunchCard` and `AttendanceCalendar` for `ADMIN` users, personal `/api/attendance/*` endpoints did not enforce role isolation, `ADMIN` was included in `DEFAULT_SHIFT_ELIGIBLE_ROLES` (`SHIFT_1830`), and documentation/filters referenced unused roles (`DISPATCHER`, `OPERATIONS`). Additionally, the `/admin/attendance` page needed to shed top KPI summary cards in favor of an operational timeline and per-employee calendar view.

#### Decision
1. **Strict Attendance & Shift Role Scoping:**
   - Only **`BROKER`** and **`ACCOUNTANT`** participate in attendance, rosters, and Admin Dashboard metrics (`BROKER` selected by default on Admin Dashboard & `/admin/attendance`).
   - **`ADMIN`** and **`OWNER`** are blocked at both the UI (`/dashboard` branches on `session.user.role.code`) and API boundary (`requireAttendanceParticipantUser()` returning `403 ATT_ROLE_NOT_ELIGIBLE` on `/api/attendance/today`, `punch-in`, `punch-out`, `break/start`, `break/end`, and `monthly`).
   - **`ADMIN`** is added to `EXCLUDED_SHIFT_ASSIGNMENT_ROLES` alongside `OWNER`, and `ACCOUNTANT` remains manual-assignment-only in `/admin/shifts` (`DEFAULT_SHIFT_ELIGIBLE_ROLES = ['BROKER']`).
2. **Dedicated Admin Dashboard (`/dashboard` for `ADMIN`):**
   - Renders 6 KPI cards (*On Shift Now*, *On Break*, *Late Today*, *On Leave*, *Stale Anomalies*, *Absent*), an Attendance Donut Chart (center = total active employees; slices = *Present* [`WORKING` + `ON_BREAK` + `P` + `HD`], *On Leave* [`LV`], *Absent* [`OFFLINE` + `A` + `ANOMALY_STALE`]), an *On Shift* alias card (all employees who punched in today), a *Currently on Breaks* live-duration card, a *Total Breaks of the Day* 3-field summary card, and two latest-2 request preview cards (*Pending Leave Requests* and *Pending Regularization Requests* with `View All` links).
3. **Restructured `/admin/attendance` Timeline & Employee Calendar Modal:**
   - Removes KPI cards from `/admin/attendance` and renders a per-employee **Timeline Roster Table** (Alias → Status → Proportional Work/Break Timeline Bar with hover tooltips → Total Work Time → Total Breaks → Total Break Time → `Regularize` / `Audit` actions).
   - Clicking an employee opens their monthly `AttendanceCalendar` via `GET /api/admin/attendance/employee/[userId]/monthly`, and `DayDetailModal` embeds the shared `<ShiftTimelineBar />` for both employees and admins.

#### Rationale
- Prevents phantom Admin shift/attendance records and aligns HRM strictly with actual operational roles (`BROKER` and `ACCOUNTANT`).
- Gives Administrators an executive real-time pulse on `/dashboard` while turning `/admin/attendance` into a high-density operational timeline inspector.

---

### Decision 14: Dynamic Per-Shift Stale Threshold (`shiftEnd + 3h`) & Post-Midnight Operational Date Rollover

**Date:** 2026-12-07  
**Status:** Accepted (Updates Decision 8)  

#### Context
Decision 8 previously flagged any `IN_PROGRESS` shift as `ANOMALY_STALE` after a fixed 16-hour window from `firstPunchIn`. For standard 9-hour night shifts (e.g., `19:00 – 04:00 IST`), waiting 16 hours delayed stale detection until `11:00 IST` instead of flagging forgotten punch-outs shortly after shift completion (`07:00 IST` = 3 hours after shift end, or 12 hours from scheduled start). Furthermore, both `LiveRosterTable` and `/api/admin/attendance` defaulted the `"Today"` date filter to `getISTDateString()`, causing active night shifts to vanish into `"Absent/Offline"` as soon as the clock crossed `00:00 IST`.

#### Decision
1. **Per-Shift Dynamic Stale Threshold (`BR-IST-004` update):**
   - An `IN_PROGRESS` record (`lastPunchOut = null`) becomes `ANOMALY_STALE` when `referenceTime > scheduledShiftStart + shift.durationMins + 180 minutes` (3 hours after scheduled shift end, computed from `parseShiftStartInIST(record.workDate, shift.startTime)`).
   - If an attendance record has no linked shift (`shift === null`), fall back to `firstPunchIn + 12 hours` (`720 minutes`).
2. **Post-Midnight Operational Date Resolution (`resolveOperationalWorkDate`):**
   - When the Admin Dashboard or `/api/admin/attendance` omits an explicit `?date=` parameter, the server resolves the active operational `workDate` in IST:
     1. If `todayIST` already has attendance records, use `todayIST`.
     2. Else if non-stale `IN_PROGRESS` shifts exist on `yesterdayIST` (or the most recent prior `workDate` within 24h), use that running shift's `workDate`.
     3. Else if the current IST time is before the afternoon rollover cutoff (`12:00 IST` noon by default), stay on `yesterdayIST` so completed/stale night shifts remain visible throughout the morning wrap-up window.
     4. Explicit `?date=YYYY-MM-DD` selections always bypass automatic resolution.

#### Rationale
- Anchoring stale detection to `shiftEnd + 3h` handles both early punch-ins (`BR-IST-002`) and variable shift durations accurately (e.g., 8h, 8.5h, 9h, or 10h shifts) without premature or delayed flagging.
- Server-resolved operational dates prevent the `00:00 IST` midnight cliff on live dashboards and Friday-night → Saturday-morning rosters.

---

### Decision 15: Employee-Initiated Regularization Requests (`hrm_regularization_requests`) & Dual-Entry Admin Workflow

**Date:** 2026-12-07  
**Status:** Accepted  

#### Context
Previously, only Administrators could initiate attendance corrections via the `[Regularize]` modal on `/admin/attendance`. With dynamic `shiftEnd + 3h` stale detection and calendar visibility, employees need a formal self-service way to request regularization for `ANOMALY_STALE`, `A` (missed punch), `HD`, or `P` days directly from their calendar `DayDetailModal`, routed to an Admin approval queue with notification badges (parallel to Leave Approvals), while Admins also retain direct `[Regularize]` access on the `/admin/attendance` timeline table.

#### Decision
1. **New HRM-Owned Table (`hrm_regularization_requests`):**
   - Add `RegularizationRequest` (`hrm_regularization_requests`) and `RegularizationStatus` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`) via an HRM-only migration (`npm run db:verify-migrations` compliant; zero CRM mutations).
   - Store `userId`, nullable `attendanceRecordId` (`onDelete: SetNull`, allowing requests on unpunched `A` weekdays), `workDate`, `requestedPunchIn`, `requestedPunchOut`, `reason`, `status`, `reviewedBy`, `reviewedAt`, and `adminNotes`.
2. **Employee Request & Dedicated Admin Queue (`/admin/regularizations`):**
   - Non-admin employees (`BROKER`, `ACCOUNTANT`) can submit or cancel `PENDING` regularization requests from `DayDetailModal` in `/dashboard` (`POST /api/regularizations`, `GET /api/regularizations`, `POST /api/regularizations/[id]/cancel`).
   - Administrators see a **`Regularizations`** nav link (`/admin/regularizations`) with a live pending count badge in `Navbar`, a max-2 preview card on Admin `/dashboard`, and full Approve/Reject controls on `/admin/regularizations`.
   - Approving a regularization request runs inside `prisma.$transaction`: upserts/updates `hrm_attendance_records` (auto-closing any open breaks, recalculating gross/net/timeliness/status, setting `isRegularized = true`), creates an immutable `hrm_attendance_audit_logs` entry, and marks the request `APPROVED`.
   - Direct `[Regularize]` (`AttendanceEditModal`) remains available on `/admin/attendance` timeline rows for Admin-initiated adjustments.

#### Rationale
- Mirrors the proven `Leaves` vs. `Leave Approvals` mental model without cluttering `/admin/attendance`'s timeline view.
- Guarantees full auditability (`AttendanceAuditLog` + `isRegularized = true`) whether a fix originates from an employee request or a direct Admin edit.

---

### Decision 16: CRM-Synced IP Restriction Enforcement, Admin Calendar Direct Regularization & Break Regularization (`IN_PROGRESS` Included)

**Date:** 2026-12-08  
**Status:** Accepted  

#### Context
1. **IP Restriction Parity:** `cb_crm` enforces office IP whitelisting via `allowed_ips` and `'settings:ip-restrictions'` bypass permissions in `role_permissions`, whereas `cb_hrm` (the sole login front-door for both apps) had no IP checks at login, SSR layouts, or API routes. Users on unauthorized IPs could still sign into HRM and access HRM attendance/leave portals until clicking **Open CRM**.
2. **Admin Calendar Regularization:** Administrators inspecting an employee's monthly calendar via `EmployeeCalendarModal` -> `DayDetailModal` had read-only visibility with no shortcut to regularize that day without navigating back to `/admin/attendance`.
3. **Granular Break Regularization (Including `IN_PROGRESS` Shifts):** Employees and Admins needed to request and edit individual break intervals (`BreakRecord`: add missed breaks, fix forgotten break-end times, remove accidental breaks), including while an attendance shift is still `IN_PROGRESS` (`lastPunchOut = null`), instead of only overriding an aggregate `totalBreakMinutes` number.

#### Decision
1. **CRM-Owned IP Restriction Enforced Across All HRM Boundaries (Backend + Frontend):**
   - Declare `AllowedIp` (`@@map("allowed_ips")`) in `cb_hrm/prisma/schema.prisma` strictly as a **read-only CRM reference model** (zero HRM migrations touch `allowed_ips`; CRM remains the sole UI/admin source of truth for allowed IPs and role bypass permissions).
   - Port CRM's exact evaluation rule (`isAccessAllowedFromIp(userId, clientIp)`):
     - Bypass if user is active and `hasPermission(userId, 'settings:ip-restrictions')` is true (`ADMIN` role automatically bypasses; granted roles bypass).
     - Explicitly disabled IPs (`isActive = false`) in `allowed_ips` are blocked.
     - Loopback addresses (`127.0.0.1`, `::1`, `localhost`) are permitted unless explicitly disabled.
     - All other requests must match an active IPv4, IPv6, or IPv4 CIDR entry in `allowed_ips`.
   - Enforce on **every boundary** (never frontend-only):
     - Credentials sign-in (`src/lib/auth.ts` / `authenticateUser` & `/api/auth/login`) returning `403 AUTH_UNAUTHORIZED_IP`.
     - `src/middleware.ts` exempting `/ip-blocked`, `/api/auth/slo`, and `/api/health`.
     - Server layouts (`(portal)/layout.tsx` & `(admin)/layout.tsx`) redirecting blocked sessions to `/ip-blocked?ip=...`.
     - Backend API helpers (`requireAuthenticatedUser()` and dependents in `src/lib/apiHelpers.ts`, plus `/api/auth/sso/token`) rejecting unauthorized IPs with `403 IP_RESTRICTED`.
2. **Admin Direct Regularization Inside Employee Calendar (`DayDetailModal`):**
   - Pass employee context (`adminTargetEmployee`) from `EmployeeCalendarModal` -> `AttendanceCalendar` -> `DayDetailModal`.
   - When `ADMIN` inspects a day in an employee's calendar, hide the employee request form and display **`Regularize Attendance`**, opening `<AttendanceEditModal />` pre-filled with that day's data (`POST /api/admin/attendance/regularize`, strictly backend-gated by `requireAdminUser()`) and refreshing the calendar on save. All non-future days (including `LV` / `WO`) are inspectable in Admin calendar mode.
3. **Separate Break Regularization Workflow (`hrm_break_regularization_requests`) & Field-Level Audit Ledger (`hrm_attendance_audit_logs`):**
   - **Distinct Flows & Tables:** Keep attendance punch requests (`hrm_regularization_requests` -> `requestedPunchIn`, `requestedPunchOut`) completely separate from break requests (`hrm_break_regularization_requests` -> `attendanceRecordId`, optional `breakRecordId`, `action`: `'ADD' | 'EDIT' | 'DELETE'`, `requestedBreakStart`, `requestedBreakEnd`), plus enum `BreakRegularizationAction`.
   - **Mid-Shift (`IN_PROGRESS`) Break Requests:** Employees can request break regularizations on `IN_PROGRESS` shifts (as well as `ANOMALY_STALE`, `P`, `HD`, `A`) via `/api/break-regularizations` without touching `firstPunchIn` or `lastPunchOut` (so active shifts stay `IN_PROGRESS`).
   - **Backend Break Validation:** Every `ADD`/`EDIT` break must satisfy `breakStart < breakEnd`, fall within `[firstPunchIn, lastPunchOut]` (or `[firstPunchIn, referenceTime]` for `IN_PROGRESS`), and not overlap existing breaks for that shift.
   - **One Unified `/admin/regularizations` Page with 2 Tabs:** Render **Regularization Requests** (side-by-side columns for **Attendance Regularizations** and **Break Regularizations** with independent status filters) and a strictly read-only **Audit History** ledger (backed by `GET /api/admin/audit-logs`, with combined pending badge in `Navbar` and combined top-2 preview in `AdminDashboard`). Both direct regularizations (`AttendanceEditModal`) and request approvals run via `requireAdminUser()`.
   - **CRM-Style Field-Level Audit Ledger (Upgraded `hrm_attendance_audit_logs`):** Upgrade `hrm_attendance_audit_logs` inside the HRM migration to record one immutable append-only row **per changed field** (`employeeId`, `adminId` + `changedByRole` e.g. `ADMIN` / future `HR`, `category` `ATTENDANCE | BREAK`, `source` `DIRECT_EDIT | REQUEST_APPROVAL`, `fieldChanged`, `oldValue`, `newValue`, `reason`, `createdAt`) alongside `previousValues`/`newValues` snapshots — providing a complete read-only who/what/before/after ledger analogous to CRM `shipment_audit_logs`.

#### Rationale
- Closing IP checks in HRM eliminates the gap where blocked employees could still enter HRM before hitting CRM.
- Separating `hrm_break_regularization_requests` from `hrm_regularization_requests` cleanly isolates punch regularization from break-record edits (especially for live `IN_PROGRESS` shifts).
- Recording granular field-level audit rows in `hrm_attendance_audit_logs` ensures full accountability across Admins and future HR roles.

---

### Decision 17: Regularization Modal UX, Exact-Change Audit Diff Precision & Admin Rejection Audit Logging

**Date:** 2026-12-08  
**Status:** Accepted  

#### Context
1. **Admin Calendar Action Clarity & Card Layout (`DayDetailModal`, `AttendanceEditModal`, `EmployeeCalendarModal`, `LiveRosterTable`):**
   - Admins opening `DayDetailModal` from an employee's calendar saw a button labeled **`Regularize Attendance`**, even though `AttendanceEditModal` edits both attendance punches/status and individual break intervals.
   - Summary stat cards on the left of `DayDetailModal` were short relative to the split action column on the right, and modal cards / break lists had fixed `max-h-* overflow-y-auto` inner scrollbars instead of expanding cleanly with content in both Admin and non-Admin views.
2. **Spurious & Derived Audit Log Rows (`hrm_attendance_audit_logs`):**
   - `AttendanceEditModal` uses minute-precision `<input type="datetime-local">` controls, which stripped seconds/milliseconds from untouched DB timestamps (`firstPunchIn`, `lastPunchOut`, `BreakRecord` start/end). `buildAttendanceAndBreakDiffs()` compared raw millisecond `.getTime()` values and emitted false-positive audit rows whose `oldValue` and `newValue` rendered identically (e.g., `23:34 IST -> 23:34 IST`, `Break #2: 00:11 -> 03:01 (170m) -> 00:11 -> 03:01 (170m)`).
   - Editing or approving a break interval also logged a redundant derived `Total Break Minutes` row alongside the changed break row.
3. **Missing Rejection Audit Trail:**
   - Admin rejections (`POST /api/admin/regularizations/[id]/reject` and `POST /api/admin/break-regularizations/[id]/reject`) enforced a mandatory `adminNotes` reason on the request table, but did not record an immutable entry in `hrm_attendance_audit_logs`. Moreover, `AttendanceAuditLog.attendanceRecordId` was non-nullable, preventing rejection logging on absent days with no `AttendanceRecord` yet.

#### Decision
1. **Modal Labels & Auto-Expanding Card Layout (Admin & Non-Admin):**
   - Rename the Admin trigger and edit modal title to **`Regularize Attendance & Breaks`**.
   - Increase left-side summary card heights (`p-4 min-h-[88px]`) in `DayDetailModal`, move action buttons (`Regularize Attendance & Breaks`, `Request Regularization`, `Request Break Regularization`) to the **bottom** of a single-column (`max-w-2xl`) card instead of a right-side split, remove fixed `max-h-* overflow-y-auto` from modal cards and break lists (`DayDetailModal`, `AttendanceEditModal`, `EmployeeCalendarModal`, and `LiveRosterTable`'s audit modal), and rely on outer backdrop scrolling (`overflow-y-auto` + `my-auto`) so cards expand naturally based on content.
2. **Exact-Change Diffing (Minute Precision & No Derived Totals):**
   - Preserve original sub-minute ISO timestamps on untouched fields/breaks in `AttendanceEditModal` and omit `breaks` when `breaksModified` is false.
   - Compare timestamps at IST minute granularity (`toISTDateTimeLocal`) in `buildAttendanceAndBreakDiffs()`, match unchanged breaks across any index shift before pairing edits/adds/removes, and omit derived `Total Break Minutes` rows whenever break intervals changed (retaining `Total Break Minutes` logging only for manual `totalBreakMinutesOverride` edits with no break interval changes).
3. **Nullable `attendanceRecordId`, `workDate`, and Admin Rejection Logging (`20261208035000_audit_log_nullable_record_and_work_date`):**
   - Alter `hrm_attendance_audit_logs` (`hrm_*`-only migration) to make `attendanceRecordId` nullable (`ON DELETE SET NULL`) and add `workDate TEXT` + `@@index([workDate, createdAt])`.
   - Record every Admin rejection (`source = "REQUEST_REJECTION"`, `category = "ATTENDANCE" | "BREAK"`, `newValue = "REJECTED"`, mandatory `reason = adminNotes`, `adminId` = actor user ID, `changedByRole` = actor role code) inside the same Prisma transaction as the request status update — also preparing `hrm_attendance_audit_logs` to host future Leave approval/rejection/balance audit logs in the same unified ledger.

#### Rationale
- Keeps the Audit History ledger clean, noise-free, and strictly focused on what actually changed.
- Ensures full accountability for both approvals and rejections (even on unpunched absent days) while preserving `adminId` as the exact actor `user.id` alongside `changedByRole`.

---

### Decision 18: Leave & Leave Balance Audit Pipeline, `actorId` Rename & Granular CRM-Synced HRM RBAC

**Date:** 2026-12-08  
**Status:** Accepted  

#### Context
1. **Leave & Leave Balance Audit Coverage:** While attendance and break regularizations (direct edits, approvals, and rejections) are logged in `hrm_attendance_audit_logs`, Leave Request approvals/rejections, manual Leave Balance adjustments, and year-end Carry-Forward rollovers were not yet written to the immutable audit ledger. Additionally, manual Leave Balance adjustments allowed empty notes and did not capture the acting user's ID in the service layer.
2. **Actor Column Naming (`adminId` → `actorId`):** As non-`ADMIN` roles (such as a future `HR` role) gain granular HRM permissions via CRM's `role_permissions` matrix, naming the actor column `adminId` on `hrm_attendance_audit_logs` is misleading.
3. **Granular Backend & Frontend RBAC:** Admin routes and UI (`requireAdminUser()`, `(admin)/layout.tsx`, `Navbar.tsx`, `/admin/regularizations`, `/admin/leaves`, `LiveRosterTable`, `DayDetailModal`) hardcoded `role.code === 'ADMIN'` checks instead of enforcing the shared `permissions` / `role_permissions` tables managed in CRM.

#### Decision
1. **Non-Destructive Column Rename (`adminId` → `actorId`):**
   - Run an HRM-only migration (`ALTER TABLE "hrm_attendance_audit_logs" RENAME COLUMN "adminId" TO "actorId"`) preserving all existing audit rows and foreign key integrity (`actorId -> users.id`, relation `"ActorAuditLogs"`), paired with `changedByRole`.
2. **Complete Leave & Leave Balance Audit Pipeline (`hrm_attendance_audit_logs`):**
   - Reuse `hrm_attendance_audit_logs` (zero new tables) with `category` values `"LEAVE"` and `"LEAVE_BALANCE"`, and `source` values `"REQUEST_APPROVAL"`, `"REQUEST_REJECTION"`, `"DIRECT_EDIT"`, and `"CARRY_FORWARD"`.
   - Log every Leave Request approval and rejection inside `prisma.$transaction`.
   - Make `notes` / reason **mandatory** (`400 LV_EMPTY_REASON`) for manual Leave Balance adjustments (`PUT /api/admin/leave-balances/adjust` & `AdminLeaveBalancesManager`), pass `actorId` into both `adjustEmployeeLeaveBalance` and `runCarryForwardRollover`, and log only rows where balance values (`adjustedDays`, `entitledDays`, or `carriedForwardDays`) actually changed.
   - Add an **`Audit History`** tab to `/admin/leaves` displaying `LEAVE` + `LEAVE_BALANCE` logs via the shared `AdminAuditLogTable`.
3. **Granular HRM Permissions Registered in CRM & Enforced Across Both Tiers:**
   - Reuse existing `attendance:edit` (*"Can edit punch times, adjust statuses, and regularize records"*) for both direct edits (`AttendanceEditModal`) and `/admin/regularizations` request approvals/rejections (no duplicate `attendance:regularize` key).
   - Register 4 new permissions in `cb_crm` (`seed.ts` & `seedPermissionsOnly.ts`, granted by default only to `ADMIN`):
     - `attendance:audit-log` (Attendance & Break Audit History tab, `GET /api/admin/audit-logs` for `ATTENDANCE`/`BREAK`, row `[Audit]` drawer)
     - `leave:manage-balances` (`/admin/leaves` Employee Balances tab, adjust & carry-forward endpoints)
     - `leave:manage-types` (`/admin/leaves` Leave Types tab, leave-type CRUD endpoints)
     - `leave:audit-log` (`/admin/leaves` Audit History tab, `GET /api/admin/audit-logs` for `LEAVE`/`LEAVE_BALANCE`)
   - **Live DB RBAC + IP Enforcement (`requirePermission`):** Query `role_permissions` live in `cb_hrm` (with `ADMIN` full bypass) after verifying active status and `allowed_ips` IP rules, so permission toggles in CRM take effect immediately.
   - **Strict Scoping & Self-Action Guard:**
     - `GET /api/admin/audit-logs` enforces category-level permission checks (`403` on unauthorized categories; `ALL` filters strictly to permitted categories).
     - `GET /api/admin/dashboard` omits roster/pending sections the caller lacks permission for.
     - Non-`ADMIN` actors are blocked (`403`) from approving/rejecting their own leave/regularization requests or adjusting their own leave balances.
     - Server layouts, `Navbar`, `/admin/regularizations`, `/admin/leaves`, `LiveRosterTable`, and `DayDetailModal` hide all unpermitted links, tabs, and action buttons in the frontend.

#### Rationale
- Keeping all HRM audit trails in `hrm_attendance_audit_logs` with `actorId` + `changedByRole` delivers one consistent, immutable compliance ledger across Attendance, Breaks, and Leaves.
- Reusing `attendance:edit` and splitting Leave Types, Leave Balances, and Audit Logs into distinct CRM-managed keys gives exact control when onboarding `HR` or supervisory roles without permission sprawl.

---

## Decision 19: Admin Dashboard Live Working/Present Metrics, Symmetric Present & Break Tables, and Portal Timeline Tooltips (2026-12-08)

#### Context
1. On `/dashboard`, the *On Shift* / *On Shift Now* card previously mixed employees on break and punched-out employees with actively working staff, while the *Stale / Anomaly* KPI card occupied a slot better used for a persistent **Present Today** headcount (all real punch-ins regardless of current/exit status, including `ANOMALY_STALE`, excluding synthetic `LV`/`WO`/`A` rows).
2. In Row 3, Admins needed visibility into both **Present Today** (`Agent`, `Status`, `Shift Time` + punch-in/out times) and **Daily Break Summary** (`Agent`, `Breaks`, `Duration`, including `0` / `0s` for employees with no breaks) in a balanced side-by-side table layout.
3. Hovering on `ShiftTimelineBar` boundaries inside `overflow-x-auto` tables caused vertical container reflow and tooltip flicker because `bottom-full` tooltips expanded above the scrollable table wrapper while competing with native `title` tooltips and full-object hover state across 1s live ticks.

#### Decision
- Strictly scope **Working** KPI (`kpis.workingCount`) and the **Currently Working** card (`currentlyWorkingAliases`) to `liveState === 'WORKING'` (`IN_PROGRESS` and not on break).
- Replace *Stale / Anomaly* KPI with **Present Today** (`kpis.presentTodayCount`), counting `IN_PROGRESS`, `P`, `HD`, and `ANOMALY_STALE` (aligned 1-to-1 with the Donut **Present** slice and the **Present Today** table row count).
- Replace Row 3 with a balanced `lg:grid-cols-2` pair: **Present Today** table (`Agent`, `Status`, `Shift Time` + punch-in/out range across all real punch-ins) beside **Daily Break Summary** (`Agent`, `No. of Breaks`, `Total Duration`, strictly scoped to employees with `>= 1` break so zero-break employees are not duplicated).
- Replace `AdminDashboard`'s `30s` polling and add live polling to `LiveRosterTable` with **silent 3-second (`3000ms`) visible polling + `focus`/`visibilitychange` refresh** (keeping `loading` false during background refreshes).
- Refactor `ShiftTimelineBar` tooltips to track `hoveredSegId: string | null` and render via a `document.body` `createPortal` (`position: fixed`), removing `space-y-1` and duplicate native `title` popups.

#### Rationale
- Zero DB schema changes; strictly separating real punch-ins from `LV`/`WO`/`A` records ensures accurate headcounts without conflating leave placeholders with physical attendance, while portal tooltips completely eliminate scroll-container boundary jitter.

---

## Decision 20: Evaluate Attendance Status & UI Work/Shift Time on Total Shift Time (`grossMinutes`), Plus One-Time Backfill Migration (2026-12-11)

#### Context
1. Previously, attendance completion status (`P` / `HD` / `A`) and UI duration readouts evaluated **`netWorkMinutes`** (`(lastPunchOut - firstPunchIn) - totalBreakMinutes`), deducting break minutes from the shift total before checking the `>= 450` mins (`7.5h` → `P`) and `>= 300` mins (`5.0h` → `HD`) cutoffs.
2. Business policy defines the `7.5h` (`450m`) and `5.0h` (`300m`) thresholds against **total shift time** (`grossMinutes` = working + breaks, i.e., `lastPunchOut - firstPunchIn`), and expects all attendance/dashboard duration displays — including `/admin/attendance` (`Work Time` heading kept intact), Admin Dashboard (`Present Today` `Shift Time`), Employee Calendar (`Work Hours` & day cells), `PunchCard`, and `DayDetailModal` — to display total shift time rather than break-subtracted net work time.
3. Existing completed database rows in `hrm_attendance_records` were previously sealed using `netWorkMinutes` and must be recalculated cleanly without modifying Railway's Start Command or re-running updates on future deploys.

#### Decision
- **Status Evaluation on Total Shift Time (`grossMinutes`):**
  - Update `evaluateAttendanceStatus(totalShiftMinutes)` (same thresholds: `>= 450` → `'P'`, `>= 300` → `'HD'`, `< 300` → `'A'`) and pass **`grossMinutes`** (never `netWorkMinutes`) across all backend evaluation sites:
    1. `punchOut()` in `src/service/attendance.service.ts` (both open-break auto-close and standard punch-out paths)
    2. `prepareRegularizationTx()` in `src/service/adminAttendance.service.ts`
    3. `approveBreakRegularizationInTransaction()` in `src/repository/breakRegularization.repository.ts` (editing breaks still recalculates `totalBreakMinutes` & `netWorkMinutes` for reference, without altering `P`/`HD`/`A` when `grossMinutes` is unchanged)
  - Keep `grossMinutes`, `totalBreakMinutes`, and `netWorkMinutes` persisted on `hrm_attendance_records` (zero schema column drops or breaking API removals; no new Prisma schema columns needed).
- **Total-Time UI Alignment Across Admin & Employee Portals:**
  - `/admin/attendance` (`LiveRosterTable.tsx`): Keep the column heading **`Work Time`**, while updating `computeWorkSeconds()` and total-hour readouts to show total shift span (`grossSeconds` / `grossMinutes`).
  - `/dashboard` (`AdminDashboard.tsx` & `adminAttendance.service.ts`): Pass `grossMinutes` in `presentTodayEntries` and compute `Present Today` → **`Shift Time`** using total span (`computeSpanSeconds`, falling back to `grossMinutes` for `ANOMALY_STALE`) instead of subtracting breaks.
  - Employee Calendar (`AttendanceCalendar.tsx`): Show total shift hours (`summary.totalGrossMinutes` and `(day.grossMinutes / 60).toFixed(1)h` day badges) under clean `Total Work Hours` labeling.
  - `PunchCard.tsx` & `DayDetailModal.tsx`: Replace `Net Working Time` / `Net Working` break-subtracted labels with **`Total Work Time`** / **`Work Time`** displaying gross total span alongside `Gross Elapsed` / `Gross Duration` and `Total Breaks`.
- **One-Time Prisma SQL Data Backfill Migration (No Start Command Change):**
  - Author a strictly `hrm_*`-scoped Prisma migration (`prisma/migrations/<ts>_backfill_status_from_gross_minutes/migration.sql`) executing a single-pass `UPDATE "hrm_attendance_records"` for completed records (`"status" IN ('P', 'HD', 'A') AND "lastPunchOut" IS NOT NULL`, including `isRegularized = true` rows, leaving `IN_PROGRESS`, `LV`, `WO`, and `ANOMALY_STALE` untouched) wherever saved `status` differs from `grossMinutes` thresholds.
  - Runs automatically **once** on deploy via the existing `npx prisma migrate deploy && npm run start` Start Command (`_prisma_migrations` prevents any re-execution on future deploys) and complies with `scripts/verify-hrm-migrations.mjs`.

#### Rationale
- Matches payroll/operations policy (`450m` / `300m` measured on total shift span) with zero destructive schema changes (`netWorkMinutes` stays preserved in DB).
- A pure SQL Prisma migration passes migration isolation checks, runs strictly once via `_prisma_migrations`, avoids `tsx` devDependency issues in production containers, and keeps Railway's Start Command untouched.







