# Project Data: Capital Bridge HRM

This document serves as the authoritative metadata repository, business rules dictionary, permission catalog, and functional/non-functional requirements specification for **Capital Bridge HRM (CB HRM)** — the employee self-service and attendance management platform of Capital Bridge Logistics LLC.

---

## 1. Core Metadata

- **Project Name:** Capital Bridge HRM (CB HRM)
- **Company:** Capital Bridge Logistics LLC
- **Primary Domain:** Employee Self-Service, Attendance Engine, Break Tracking & Leave Management
- **Primary Timezone:** Indian Standard Time (`Asia/Kolkata` / UTC+05:30) — all punch clocks, shift schedules, work date calculations, and attendance statuses strictly evaluate against IST.
- **Architecture:** Next.js 16 App Router monolith, TypeScript, Prisma ORM, PostgreSQL (shared instance with CB CRM), NextAuth.js v5 / JWT session engine, Tailwind CSS, shadcn/ui.
- **Local Development URL:** `http://localhost:3001` (coexists with CB CRM on port `3000`)
- **Production URL:** `https://hrm.capitalbridgelogistics.com`
- **Companion Application:** Capital Bridge CRM (`https://crm.capitalbridgelogistics.com`)
- **Database Name:** `cb_crm` (Shared PostgreSQL instance)
- **Repository Location:** `cb_hrm`

---

## 2. Technical Stack & Architectural Layers

### Core Technologies
- **Next.js 16 (App Router):** Server components, server actions, and route handlers under `src/app/api/`.
- **TypeScript:** Strict type-safety enabled across all layers.
- **Prisma ORM:** Manages `hrm_*` native models and provides typed read-only models for CRM user entities.
- **NextAuth.js v5 / Session Management:** Authenticates against CRM `users` credentials with bcrypt password verification.
- **shadcn/ui + Tailwind CSS:** Clean visual system matching CB CRM's slate/zinc aesthetic.
- **Vitest + React Testing Library:** Unit and integration testing harness.
- **Lucide React:** Iconography suite.
- **date-fns & date-fns-tz:** Timezone-precise date calculations for Indian Standard Time.

### Three-Layer Architecture
All application code is strictly partitioned into three layers:
1. **Repository Layer (`src/repository/`):** Pure Prisma database interactions. Handles atomic queries, transactions, and composite relational fetching. No HTTP logic or business calculations.
2. **Service Layer (`src/service/`):** Pure business logic (e.g., IST shift date calculation, total shift hours & break calculation, grace period calculation, leave deduction, SSO token generation). No direct HTTP request/response dependencies.
3. **Controller / Route Handler Layer (`src/app/api/`):** HTTP request parsing, Zod schema validation, session validation, service delegation, error status formatting, and JSON responses.

---

## 3. Business Rules & Operational Logic

### 3.1 The Indian Standard Time (IST) Night-Shift Engine
Capital Bridge operations run night shifts aligned with US freight brokerage trading hours. Shifts begin in the Indian evening and conclude the following morning.

#### Master Shift Catalog
| Shift Code | Display Name | Scheduled Start (IST) | Scheduled End (IST) | Standard Duration |
|---|---|---|---|---|
| `SHIFT_1700` | 17:00 - 02:00 IST | 17:00 | 02:00 (+1 day) | 9.0 hours (540 mins) |
| `SHIFT_1730` | 17:30 - 02:30 IST | 17:30 | 02:30 (+1 day) | 9.0 hours (540 mins) |
| `SHIFT_1800` | 18:00 - 03:00 IST | 18:00 | 03:00 (+1 day) | 9.0 hours (540 mins) |
| `SHIFT_1830` | 18:30 - 03:30 IST | 18:30 | 03:30 (+1 day) | 9.0 hours (540 mins) |
| `SHIFT_1900` | 19:00 - 04:00 IST | 19:00 | 04:00 (+1 day) | 9.0 hours (540 mins) |
| `SHIFT_1930` | 19:30 - 04:30 IST | 19:30 | 04:30 (+1 day) | 9.0 hours (540 mins) |

#### Rule BR-IST-001: Calendar Date Anchoring (`workDate`)
- A shift's `workDate` is permanently bound to the **calendar date in IST** when the employee first punches in.
- *Example:* An employee on `SHIFT_1900` punches in at 18:50 IST on October 31 and punches out at 03:40 IST on November 1.
  - The record's `workDate` is strictly `"2026-10-31"`.
  - All gross hours, break minutes, net work minutes, and attendance statuses belong exclusively to October 31.
  - November 1 remains completely clean and available for that evening's scheduled shift.

#### Rule BR-IST-002: Early Arrival Grace Window
- Employees are permitted to punch in up to **120 minutes (2 hours)** before their scheduled shift start time.
- Early punches accrue gross time without penalty and without altering the scheduled shift window.

#### Rule BR-IST-003: Late Threshold (`isLate` Flag)
- A 15-minute grace period is provided beyond the scheduled start time.
- If `firstPunchIn` occurs $\le (\text{shiftStartTime} + 15\text{ minutes})$, the shift is on time (`isLate = false`, `lateMinutes = 0`).
- If `firstPunchIn` occurs $> (\text{shiftStartTime} + 15\text{ minutes})$, the record is tagged `isLate = true`, and `lateMinutes` records the exact tardiness beyond scheduled start.

#### Rule BR-IST-004: Dynamic Per-Shift Stale Safeguard (Forgotten Punch-Out — Decision 14)
- If an attendance record remains in `IN_PROGRESS` (including while `ON_BREAK`) for more than **3 hours (180 minutes) past the assigned shift's scheduled end** (`parseShiftStartInIST(workDate, shift.startTime) + shift.durationMins + 180 mins`), the system automatically marks it as `ANOMALY_STALE` and flags it for Regularization.
- Example: For a 9-hour `SHIFT_1900` (`19:00 – 04:00 IST`), stale detection triggers at **07:00 IST** (12 hours after scheduled shift start), regardless of early arrival.
- If an attendance record has no linked `shift`, it falls back to **12 continuous hours** from `firstPunchIn`. The live timer stops accumulating automatically to avoid corrupting attendance records.

#### Rule BR-IST-005: Post-Midnight Operational Date Rollover (Decision 14)
- When Admin Dashboard or Admin Live Roster queries `"Today"` without an explicit `?date=` parameter, the server resolves the active operational `workDate`:
  1. If `todayIST` already has attendance records, use `todayIST`.
  2. Else if non-stale `IN_PROGRESS` shifts exist on `yesterdayIST` (or prior active night shift), use that running shift's `workDate` (e.g., at `01:30 IST` on Dec 8 while Dec 7 shifts are running, `"Today"` resolves to `"2026-12-07"`).
  3. Else if current IST time is before the afternoon rollover cutoff (`12:00 IST`), keep `yesterdayIST` so completed/stale shifts from the night that just ended remain visible all morning.
  4. Explicit `?date=YYYY-MM-DD` selections always override automatic rollover.

---

### 3.2 Working Hours & Attendance Status Rules

#### Rule BR-ATT-001: Shift Duration Formulas
$$\text{Total Shift Minutes (Gross)} = \text{lastPunchOut} - \text{firstPunchIn}$$
$$\text{Net Work Minutes} = (\text{lastPunchOut} - \text{firstPunchIn}) - \text{Total Break Minutes}$$
*(Note: `grossMinutes`, `totalBreakMinutes`, and `netWorkMinutes` are all persisted on `hrm_attendance_records`; effective Decision 20, status evaluation and `Work Time` / `Shift Time` displays use **Total Shift Minutes (`grossMinutes`)**.)*

#### Rule BR-ATT-002: Status Evaluation Matrix
Upon shift completion (`PUNCH_OUT`), the record's final status is calculated from **Total Shift Minutes (`grossMinutes`)**:

| Condition | Status Code | Label | UI Badge Color | Description |
|---|:---:|---|---|---|
| Shift active / punch-out pending | `IN_PROGRESS` | In Progress | Blue / Animated Pulse | Active live work shift |
| $\text{Total Shift Time} \ge 450\text{ mins}$ ($\ge 7.5\text{ hrs}$) | `P` | Present (Full Day) | Emerald Green | Completed full shift |
| $300 \le \text{Total Shift Time} < 450\text{ mins}$ ($5.0\text{–}7.5\text{ hrs}$) | `HD` | Half Day | Amber / Orange | Completed partial shift |
| $\text{Total Shift Time} < 300\text{ mins}$ ($< 5.0\text{ hrs}$) | `A` | Absent | Rose / Red | Insufficient shift hours |
| Approved leave record covers `workDate` | `LV` | Approved Leave | Indigo Blue | Excused planned absence |
| Saturday or Sunday without scheduled punch | `WO` | Week Off | Muted Slate | Standard company weekend |
| Shift active $> (\text{shiftEnd} + 3\text{h})$ without punch-out | `ANOMALY_STALE` | Stale Shift | Rose / Alert | Flagged for Regularization (`BR-IST-004`, `12h` fallback if unshifted) |

---

### 3.3 Unlimited Break State Machine

#### Rule BR-BRK-001: Unlimited Break Frequency
- There are no arbitrary limits on the number of breaks an employee may take (e.g., no rigid 15-15-30 restrictions).
- Every break is modeled as an individual `BreakRecord` with `breakStart`, `breakEnd`, and `durationMinutes`.

#### Rule BR-BRK-002: Finite State Machine (FSM) Transitions
- `IDLE` $\xrightarrow{\text{PUNCH\_IN}}$ `WORKING` (Work timer starts)
- `WORKING` $\xrightarrow{\text{TAKE\_BREAK}}$ `ON_BREAK` (Work timer pauses, break timer starts)
- `ON_BREAK` $\xrightarrow{\text{RESUME\_WORK}}$ `WORKING` (Break timer closes, work timer resumes)
- `WORKING` $\xrightarrow{\text{PUNCH\_OUT}}$ `COMPLETED` (Shift sealed, hours calculated)
- `ON_BREAK` $\xrightarrow{\text{PUNCH\_OUT}}$ `COMPLETED` (**Auto-close rule:** Current break is automatically ended at the punch-out timestamp, its duration finalized, and the shift is completed).

---

### 3.4 Leave Management & Admin Regularization

#### Rule BR-LV-001: Monthly Paid Leave Accrual, 3-Month Probation Cutoff & Leave Application
- **Single Default Paid Leave (`PAID`):** Company leave policy uses **Paid Leave (`PAID`)** (`isPaid = true`) as the sole seeded leave type in `hrm_leave_types`, with configurable `allowCarryForward`, `maxCarryForwardDays`, and `isActive` flags manageable via the Admin Leave Types Edit UI. (Administrators may still create/disable custom types dynamically without migrations; inactive types are hidden on employee `/leaves` balance cards and blocked for new applications.)
- **3-Month Probation & 15th-of-Month Cutoff (`users.dateOfJoining` in IST):**
  - If `dateOfJoining` is on or before the **15th** of a month (`day <= 15`), the joining month counts as Month 1 of the 3-month waiting period; accrual begins on the 1st of **`joiningMonth + 3`** (e.g., joined Nov 1–15 → wait Nov, Dec, Jan → `+1` starts **Feb 1**).
  - If `dateOfJoining` is after the **15th** (`day > 15`), the joining month does not count; accrual begins on the 1st of **`joiningMonth + 4`** (e.g., joined Nov 16–30 → wait Dec, Jan, Feb → `+1` starts **Mar 1**).
  - Employees receive **`+1` Paid Leave on the 1st of each eligible month** in IST within the **Financial Year (`April 1 – March 31`, stored as starting year `2026` = `FY 2026–27`)**, max `12` accrued days per Financial Year, plus any `carriedForwardDays` (if enabled) and manual Admin `adjustedDays` (+/-).
  - If `dateOfJoining` is `null` in CRM, earned Paid Leave defaults to `0` and `/leaves` shows a warning prompting the employee to contact an Administrator.
- **Leave-Month Balance Check & Immediate Deduction:**
  - `/leaves` displays earned Paid Leave accrued up to the current IST Financial Year month (`1=Apr ... 12=Mar`).
  - Submitting and approving Paid Leave requests evaluates accrued Paid Leave up to the requested leave's `endDate` Financial Year month for each Financial Year segment (`Apr 1 – Mar 31`; e.g., on Nov 28 with 2 accrued days so far, a `Nov 29 – Dec 1` 3-day request succeeds against December's cumulative accrual, while `Mar 30 – Apr 2` splits across two consecutive Financial Years), immediately deducting from available/used balance (`LV_INSUFFICIENT_BALANCE` if insufficient; cancelling a `PENDING` request restores availability). Unpaid (`isPaid = false`) leave types, if created by Admin, bypass balance ceilings.
- Overlapping active (`PENDING` or `APPROVED`) leave applications for the same date range are rejected (`LV_OVERLAPPING_REQUEST`).

#### Rule BR-LV-002: Automatic Attendance Updating & Audit Logging for Leaves & Balances
- When an authorized reviewer (`leave:approve`) approves a leave request (`status = APPROVED`), the system automatically ensures attendance records for all dates within the inclusive `[startDate, endDate]` range (excluding Saturdays/Sundays) are set to status `LV`, and writes an immutable `LEAVE` (`REQUEST_APPROVAL`) entry to `hrm_attendance_audit_logs` (`actorId`, `changedByRole`, `employeeId`, `workDate = startDate`).
- Rejecting a leave request (`leave:approve`) requires a non-empty `adminNotes` reason (`LV_EMPTY_REASON`) and writes an immutable `LEAVE` (`REQUEST_REJECTION`) entry to `hrm_attendance_audit_logs`.
- Manual Leave Balance adjustments (`leave:manage-balances`) require a **mandatory** non-empty `notes` reason (`400 LV_EMPTY_REASON`), and both manual adjustments (`DIRECT_EDIT`) and year-end Carry-Forward Rollovers (`CARRY_FORWARD`) write immutable `LEAVE_BALANCE` rows to `hrm_attendance_audit_logs` only when values actually change.
- Non-`ADMIN` actors are blocked (`403`) from approving/rejecting their own leave requests or adjusting their own leave balances.
- If an employee later punches in on an approved leave date, the punch overrides `LV` to `IN_PROGRESS` and subsequently evaluates based on hours worked.

#### Rule BR-REG-001: Admin & HR Regularization Audit Trail (Read-Only Ledger)
- An authorized reviewer (`attendance:edit`) can manually edit an attendance record (punch times, status, and individual `BreakRecord` intervals) directly from `/admin/attendance`, from the Admin Employee Calendar `DayDetailModal`, or by approving an employee request on `/admin/regularizations`.
- Every change requires a non-empty `reason` string, is gated on backend `requirePermission('attendance:edit')`, and blocks non-`ADMIN` actors from self-regularizing or self-approving/rejecting.
- When individual break intervals (`breaks`) are submitted, `hrm_break_records` are synced atomically inside `prisma.$transaction`, recalculating `totalBreakMinutes`, `netWorkMinutes`, and status from `grossMinutes` (preserving `IN_PROGRESS` when `lastPunchOut` stays `null`).
- Immutable append-only `AttendanceAuditLog` (`hrm_attendance_audit_logs`) rows are written **one row per actually changed field** inside the same transaction (using minute-precision timestamp matching and omitting derived `Total Break Minutes` when break intervals changed), recording:
  - `actorId` + `changedByRole` (who made the change — exact actor `users.id` + role snapshot, Admin today, HR or permitted roles later)
  - `employeeId`, optional `attendanceRecordId` (nullable for absent-day rejections and leave/balance logs), and `workDate`
  - `category` (`ATTENDANCE` | `BREAK` | `LEAVE` | `LEAVE_BALANCE`) & `source` (`DIRECT_EDIT` | `REQUEST_APPROVAL` | `REQUEST_REJECTION` | `CARRY_FORWARD`)
  - `fieldChanged`, `oldValue`, `newValue` (original value vs. updated value or `APPROVED` / `REJECTED`)
  - `previousValues` / `newValues` JSON snapshots
  - `reason` and `createdAt` timestamp
- Exposed strictly read-only on `/admin/regularizations` (`ATTENDANCE` + `BREAK`, gated by `attendance:audit-log`) and `/admin/leaves` (`LEAVE` + `LEAVE_BALANCE`, gated by `leave:audit-log`) via `GET /api/admin/audit-logs` with zero edit/delete endpoints.
- The attendance record is flagged with `isRegularized = true` (on approvals/direct edits).

#### Rule BR-REG-002: Separate Employee Attendance & Break Regularization Requests
- **Attendance Regularization (`hrm_regularization_requests`):** Non-admin employees (`BROKER`, `ACCOUNTANT`) click any past/current `ANOMALY_STALE`, `A`, `HD`, or `P` day in `DayDetailModal` to propose `requestedPunchIn`, `requestedPunchOut`, and a mandatory `reason`.
- **Break Regularization (`hrm_break_regularization_requests`):** Non-admin employees can click any `IN_PROGRESS` (active shift!), `ANOMALY_STALE`, `P`, `HD`, or `A` record in `DayDetailModal` to request a separate break fix (`ADD` missed break, `EDIT` break start/end, or `DELETE` accidental break) with a mandatory `reason` — never touching punch-in/out or ending an active `IN_PROGRESS` shift.
- Future IST dates, invalid time ranges (`requestedPunchOut <= requestedPunchIn`, `requestedBreakEnd <= requestedBreakStart`), out-of-bounds or overlapping break intervals, blank reasons, and duplicate `PENDING` requests are rejected at the backend.
- Employees can cancel their own `PENDING` attendance or break requests.
- Administrators review requests in one `/admin/regularizations` page with 2 tabs (**Regularization Requests** showing **Attendance Regularizations** and **Break Regularizations** side-by-side in separate columns | **Audit History**), combined `Navbar` badge, and combined top-2 preview card on `AdminDashboard`:
  - **Approve:** Runs inside `prisma.$transaction`, updates `hrm_attendance_records` and/or `hrm_break_records`, recalculates totals/status, sets `isRegularized = true`, records field-level `AttendanceAuditLog` entries with actor info, and marks the request `APPROVED`.
  - **Reject:** Requires non-empty `adminNotes`, marks the request `REJECTED` without altering attendance or break records, and writes an immutable `REQUEST_REJECTION` entry to `hrm_attendance_audit_logs` with the mandatory reason.

---

### 3.5 Single Sign-On (SSO) Bridge to CRM

#### Rule BR-SSO-001: One-Click Authentication Bridge
- From the HRM top navigation, an authenticated employee clicks `[Open CRM]`.
- HRM creates an HMAC-SHA256 signed JWT containing:
  - `userId`: CRM User ID
  - `email`: Employee corporate email
  - `exp`: Current time $+ 60$ seconds
  - `iss`: `"capital-bridge-hrm"`
- The browser opens `https://crm.capitalbridgelogistics.com/api/auth/sso?token=<jwt>` in a new tab.
- CRM validates the token against `SHARED_SSO_SECRET`, verifies the user is active, sets the NextAuth session cookie, and redirects immediately to CRM `/dashboard`.

---

## 4. Roles & Permissions Catalog

### 4.1 Master System Roles (Managed by CRM)
1. `ADMIN`: Full company-wide operational visibility, Admin Analytics Dashboard, leave approval, attendance regularization/approval, shift scheduling, and reporting. Excluded from personal attendance punching, personal leave requests, and shift assignments.
2. `BROKER`: Primary employee portal access (personal attendance, breaks, monthly calendar, regularization requests, leave requests, open CRM). Auto-assigned default `SHIFT_1830` if unassigned.
3. `ACCOUNTANT`: Employee portal access (personal attendance, breaks, monthly calendar, regularization requests, leave requests, open CRM). Assigned to shifts manually in `/admin/shifts`.
4. `OWNER`: Executive CRM-only oversight role; automatically redirected to CRM via SSO when visiting HRM.

*(Note: `BROKER` and `ACCOUNTANT` are the active attendance-tracked roles in HRM; `BROKER` is selected by default on Admin Dashboard and `/admin/attendance`.)*

### 4.2 HRM Permissions Catalog
Permissions are stored in the shared CRM `permissions` / `role_permissions` tables under categories `Attendance` and `Leave` (checked live in `cb_hrm` with full `ADMIN` bypass):

| Permission Code | Category | Description | Granted to Admin | Default for Employee Roles (`BROKER`, `ACCOUNTANT`) |
|---|---|---|:---:|:---:|
| `attendance:mark` | Attendance | Can punch in/out, take breaks, request regularizations, and view personal attendance. | Blocked in HRM | Yes |
| `attendance:view-all` | Attendance | Can view company-wide live rosters, team attendance, and employee calendars (`/admin/attendance`). | Yes | No |
| `attendance:edit` | Attendance | Can edit punch times/breaks (`AttendanceEditModal`) and approve/reject attendance & break regularization requests (`/admin/regularizations`). | Yes | No |
| `attendance:audit-log` | Attendance | Can view Attendance & Break Audit History (`/admin/regularizations` Audit tab, `[Audit]` drawer, `GET /api/admin/audit-logs` for `ATTENDANCE`/`BREAK`). | Yes | No |
| `leave:request` | Leave | Can submit personal leave applications and view leave balance. | Blocked in HRM | Yes |
| `leave:approve` | Leave | Can review, approve, or reject employee leave applications (`/admin/leaves` Leave Requests tab). | Yes | No |
| `leave:manage-balances` | Leave | Can adjust employee leave balances (with mandatory reason) and run carry-forward rollovers (`/admin/leaves` Employee Balances tab). | Yes | No |
| `leave:manage-types` | Leave | Can create, edit, deactivate, and delete leave types (`/admin/leaves` Leave Types tab). | Yes | No |
| `leave:audit-log` | Leave | Can view Leave & Leave Balance Audit History (`/admin/leaves` Audit tab, `GET /api/admin/audit-logs` for `LEAVE`/`LEAVE_BALANCE`). | Yes | No |

---

## 5. Functional Requirements (FR)

### Authentication & User Sync
- **FR-AUTH-001:** Users must log in using their CRM email and password verified via bcrypt.
- **FR-AUTH-002:** Inactive users (`isActive = false` in CRM) must be rejected with code `AUTH_ACCOUNT_INACTIVE`.
- **FR-AUTH-003:** Deactivating a user in CRM must immediately prevent further logins or active token usage in HRM.
- **FR-AUTH-004:** Enforce CRM's `allowed_ips` whitelist and `'settings:ip-restrictions'` / `ADMIN` bypass consistently at login (`auth.ts` & `/api/auth/login`), SSR page layouts (`/ip-blocked`), and all authenticated API routes (`403 IP_RESTRICTED` across `/api/attendance/*`, `/api/leaves/*`, `/api/regularizations/*`, `/api/admin/*`, `/api/auth/sso/token`).

### IST Clock & Shift Attendance
- **FR-ATT-001:** The dashboard must display a real-time digital clock synchronized to Indian Standard Time (IST).
- **FR-ATT-002:** An employee can punch in if they do not have an active shift in progress.
- **FR-ATT-003:** Punch-in locks the `workDate` to the current IST calendar date.
- **FR-ATT-004:** If punch-in occurs $> 15$ minutes past assigned shift start, the record must be marked `isLate = true`.
- **FR-ATT-005:** Punch-out calculates total shift (`grossMinutes`), break (`totalBreakMinutes`), and net (`netWorkMinutes`) durations and assigns status `P`, `HD`, or `A` from total shift minutes (`grossMinutes`) according to Rule BR-ATT-002.
- **FR-ATT-006:** Personal attendance history must render on a monthly calendar grid with daily detail cards containing an interactive work/break timeline bar and itemized break audit trail.
- **FR-ATT-007:** Calendar day cells must display IST punch-in and punch-out times (`HH:mm - HH:mm`), show `<firstPunchIn> - --:--` for `ANOMALY_STALE`, and `--:--` for Absent (`A`).
- **FR-ATT-008:** Personal attendance API routes and `/dashboard` punch/calendar UI must block `ADMIN` and `OWNER` roles (`403 ATT_ROLE_NOT_ELIGIBLE`).

### Break Engine
- **FR-BRK-001:** While in `WORKING` state, the employee can start a break, transitioning to `ON_BREAK`.
- **FR-BRK-002:** While in `ON_BREAK` state, the work timer stops and the break timer runs.
- **FR-BRK-003:** The employee can resume work from a break, finalizing the `durationMinutes` of that break record.
- **FR-BRK-004:** Punching out while on break automatically ends the active break record and records punch-out time.

### Leave Management
- **FR-LV-001:** Employees can submit leave applications with type, start date, end date, and reason.
- **FR-LV-002:** Administrators see pending leave requests with notification badges in the navigation header.
- **FR-LV-003:** Approving a leave marks attendance dates as `LV` and records `reviewedBy` and `reviewedAt`.
- **FR-LV-004:** Rejecting a leave records the admin's decision and keeps the employee informed.

### Admin Command Center, Dashboard & Regularization
- **FR-ADM-001:** Permissioned operators see `/dashboard` displaying the 6 KPI cards (*Working* [`liveState === 'WORKING'` strictly, excluding breaks & punched-out], *On Break*, *Late Today*, *On Leave*, *Present Today* [all real punch-ins: `IN_PROGRESS` + `P` + `HD` + `ANOMALY_STALE`], *Absent*), an Attendance Donut Chart (center = total active employees; slices = Present [`IN_PROGRESS` + `P` + `HD` + `ANOMALY_STALE`], On Leave [`LV`], Absent [`OFFLINE` + `A`]), a *Currently Working* live card (`WORKING` only), a *Currently on Breaks* live-timer card, a symmetric side-by-side Row 3 featuring *Present Today* (`Agent`, `Status`, `Shift Time` = total elapsed/gross shift duration with punch-in/out times) alongside *Daily Break Summary* (`Agent`, `Breaks`, `Duration` strictly for employees with `>= 1` break), and max-2 *Pending Leave* / *Pending Regularization* preview cards with `View All` links. Both `/dashboard` and `/admin/attendance` silently auto-refresh every 3 seconds when visible (plus on window `focus`/`visibilitychange`).
- **FR-ADM-002:** `/admin/attendance` renders a restructured Timeline Roster Table (Alias, Status, proportional Work/Break Timeline with fixed portal hover duration tooltips immune to scroll-container jitter, **Work Time** displaying total shift time including breaks, Total Breaks, Total Break Time, plus permission-gated `Regularize` and `Audit` actions) and allows selecting any employee to inspect their monthly `AttendanceCalendar` modal.
- **FR-ADM-003:** Administrators can filter rosters by operational date (with post-midnight active-shift rollover), shift, role (`BROKER` default / `ACCOUNTANT`), and status.
- **FR-ADM-004:** Administrators can edit any employee's attendance record directly or approve/reject employee-submitted regularization requests on `/admin/regularizations` (with pending-count badge in `Navbar`); every approved change generates an immutable `AttendanceAuditLog` entry.
- **FR-ADM-005:** Administrators can manage shift definitions and assign employees (`BROKER` / `ACCOUNTANT`) to shifts with effective date ranges (`ADMIN` and `OWNER` excluded).

### SSO Bridge
- **FR-SSO-001:** Authenticated users can click `[Open CRM]` to generate an HMAC-SHA256 JWT.
- **FR-SSO-002:** The JWT must expire after 60 seconds and be non-reusable.
- **FR-SSO-003:** CRM validates the token and sets a valid NextAuth session cookie for the user.

---

## 6. Non-Functional Requirements (NFR)

### Performance & Time Integrity
- **NFR-PERF-001 (Clock Drift):** Client-side IST clock must synchronize with server time on page load to prevent local OS clock manipulation; drift must remain $< 500\text{ms}$.
- **NFR-PERF-002 (API Latency):** Punch-in, break toggling, and punch-out APIs must respond in $p95 < 150\text{ms}$.
- **NFR-PERF-003 (Roster Query):** The company-wide live roster query for up to 500 concurrent employees must execute in $< 200\text{ms}$.

### Security & Data Protection
- **NFR-SEC-001 (Credential Isolation):** HRM reads `passwordHash` strictly for bcrypt comparison; passwords are never logged, echoed, or stored in plaintext.
- **NFR-SEC-002 (SSO Secret):** `SHARED_SSO_SECRET` must be at least 256 bits (32 characters) and stored securely in environment variables.
- **NFR-SEC-003 (Tamper Resistance):** All attendance timestamps are generated server-side using UTC timestamps; client-provided punch timestamps are discarded.

### Reliability & Database Safety
- **NFR-REL-001 (Zero CRM Mutation):** HRM migrations must NEVER create, modify, or drop CRM-owned tables (`users`, `roles`, `shipments`, `customers`, etc.).
- **NFR-REL-002 (Transactional Integrity):** Ending a break and punching out simultaneously must execute inside a Prisma interactive transaction (`prisma.$transaction`).
- **NFR-REL-003 (Audit Immutability):** `AttendanceAuditLog` records cannot be updated or deleted by any API route or user role.

### User Experience
- **NFR-UX-001 (Zero Page Reload):** Punch-in, break start, resume work, and punch-out actions must update the UI optimistically without full page reloads.
- **NFR-UX-002 (Responsive Design):** The attendance dashboard must function seamlessly on desktop, tablet, and mobile displays.
- **NFR-UX-003 (Visual Clarity):** Shift statuses (`P`, `HD`, `A`, `LV`, `WO`, `L`) must be color-coded and distinct for rapid visual scanning.

