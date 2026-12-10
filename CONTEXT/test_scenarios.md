# Test Scenarios & Error Messages Catalog: Capital Bridge HRM

This document catalogs all functional test scenarios, expected database assertions, and user-facing error messages for **Capital Bridge HRM (CB HRM)**. AI agents and developers must reference these coded test scenarios when authoring TDD phase checklists.

---

## 1. User-Facing Error Messages & Status Codes Catalog

All API endpoints and form validations must return standardized JSON error envelopes:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE_STRING",
    "message": "User-friendly plain English explanation."
  }
}
```

| Error Code | HTTP Status | User-Facing Message | Triggering Condition |
|---|:---:|---|---|
| `AUTH_INVALID_CREDENTIALS` | 401 | `"Invalid email or password. Please verify your company credentials."` | Password mismatch or email not found |
| `AUTH_ACCOUNT_INACTIVE` | 403 | `"Your account is deactivated in the CRM. Please contact your administrator."` | `user.isActive == false` |
| `AUTH_UNAUTHORIZED_IP` | 403 | `"Access denied: Your IP address is not authorized for company login."` | IP check fails against `allowed_ips` |
| `ATT_ALREADY_PUNCHED_IN` | 409 | `"You already have an active shift in progress for today."` | Punch-in attempted when `IN_PROGRESS` or `ON_BREAK` |
| `ATT_NO_ACTIVE_SHIFT` | 400 | `"No active shift found to punch out or record a break."` | Punch-out or break attempted when `IDLE` |
| `ATT_TOO_EARLY` | 400 | `"Punches are only allowed up to 120 minutes before scheduled shift start."` | Punch-in $> 120$ mins before shift |
| `BRK_ALREADY_ON_BREAK` | 409 | `"You are already on an active break. Please resume work before starting a new break."` | Take break attempted when state is `ON_BREAK` |
| `BRK_NOT_ON_BREAK` | 400 | `"You are not currently on break."` | Resume work attempted when state is `WORKING` |
| `LV_INVALID_DATE_RANGE` | 400 | `"End date cannot be earlier than start date."` | Leave request with `endDate < startDate` |
| `LV_OVERLAPPING_REQUEST` | 409 | `"You already have an active or pending leave request covering these dates."` | Overlapping leave application |
| `LV_EMPTY_REASON` | 400 | `"A valid reason is required when submitting a leave request."` | Blank or whitespace-only reason |
| `LV_INSUFFICIENT_BALANCE` | 400 | `"Insufficient leave balance for the requested dates."` | Paid leave exceeds available remaining balance |
| `LV_TYPE_INACTIVE` | 400 | `"Selected leave type is inactive or unavailable."` | Submitting request for deactivated leave type |
| `LV_TYPE_DUPLICATE` | 409 | `"A leave type with this code already exists."` | Admin creates duplicate leave type code |
| `LV_TYPE_IN_USE` | 409 | `"Cannot delete a leave type that has existing requests or balances. Deactivate it instead."` | Admin tries to delete referenced leave type |
| `LV_INVALID_ADJUSTMENT` | 400 | `"Adjustment would result in a negative total leave entitlement."` | Admin quota/adjustment yields `< 0` total entitlement |
| `ATT_ROLE_NOT_ELIGIBLE` | 403 | `"Personal attendance tracking is disabled for this role."` | `ADMIN` or `OWNER` calls `/api/attendance/*` or `/api/regularizations` |
| `ADM_REGULARIZATION_REASON_REQUIRED` | 400 | `"A mandatory explanation is required to edit or regularize an attendance record."` | Admin edit submitted without explanation |
| `REG_INVALID_TIME_RANGE` | 400 | `"Proposed punch-out time must be later than punch-in time."` | Regularization request with `requestedPunchOut <= requestedPunchIn` or invalid timestamps |
| `REG_FUTURE_DATE_FORBIDDEN` | 400 | `"Cannot submit a regularization request for a future date."` | Regularization request targeting `workDate > todayIST` |
| `REG_EMPTY_REASON` | 400 | `"A valid reason is required when submitting or rejecting a regularization request."` | Blank/whitespace employee reason or Admin rejection `adminNotes` |
| `REG_DUPLICATE_PENDING` | 409 | `"You already have a pending regularization request for this date."` | Duplicate `PENDING` regularization request for same `(userId, workDate)` |
| `REG_INVALID_STATE` | 400 | `"Only pending regularization requests can be modified."` | Approving, rejecting, or cancelling an already reviewed/cancelled request |
| `REG_FORBIDDEN` | 403 | `"You are not authorized to modify this regularization request."` | Employee attempting to cancel another user's regularization request |
| `SSO_TOKEN_EXPIRED` | 401 | `"The CRM access token has expired. Please launch CRM again from the portal."` | SSO JWT age $> 60$ seconds |
| `SSO_TOKEN_INVALID` | 401 | `"Invalid authentication token signature."` | HMAC validation fails |

---

## 2. Test Scenarios (Plain English & Coded)

### 2.1 Authentication & User Synchronization (`TS-AUTH`)

#### `TS-AUTH-001`: Successful Employee Login
- **Given:** A user exists in CRM `users` table with `isActive = true` and bcrypt password hash for `"ValidPass123"`.
- **When:** User submits email and `"ValidPass123"` to HRM `/api/auth/login`.
- **Then:** Returns `200 OK`, sets secure session cookie, and returns user profile with assigned role (`user.role.code`).

#### `TS-AUTH-002`: Inactive Employee Login Block
- **Given:** An employee account has `isActive = false` in the CRM `users` table.
- **When:** User submits correct credentials to HRM login.
- **Then:** Returns `403 Forbidden` with error code `AUTH_ACCOUNT_INACTIVE`. No session cookie is issued.

#### `TS-AUTH-003`: Invalid Password
- **Given:** An active user exists in the database.
- **When:** User submits incorrect password.
- **Then:** Returns `401 Unauthorized` with error code `AUTH_INVALID_CREDENTIALS`.

#### `TS-AUTH-004`: Role & Designation Resolution
- **Given:** User is linked to `roleId` (`"ADMIN"`) and `designationId` (`"Senior Freight Broker"`).
- **When:** User session is verified via `/api/auth/session`.
- **Then:** Session payload contains `role: { code: "ADMIN" }` and `designation: { name: "Senior Freight Broker" }` without referencing any nonexistent `systemRole` column.

---

### 2.2 IST Night-Shift & Punch-In Engine (`TS-ATT`)

#### `TS-ATT-001`: On-Time Punch-In within Grace Period
- **Given:** Employee is assigned `SHIFT_1900` (19:00 IST start).
- **When:** Employee punches in at 18:55 IST on `2026-11-24`.
- **Then:**
  - `hrm_attendance_records` row created with `workDate = "2026-11-24"`.
  - `firstPunchIn` matches current UTC timestamp.
  - `isLate` is `false`, and `lateMinutes` is `0`.
  - `status` is `IN_PROGRESS`.

#### `TS-ATT-002`: Early Arrival Punch-In (Up to 120 Minutes)
- **Given:** Employee assigned `SHIFT_1900`.
- **When:** Employee punches in at 17:15 IST (105 minutes early).
- **Then:**
  - Punch-in succeeds (`200 OK`).
  - `workDate = "2026-11-24"`, `isLate = false`, `lateMinutes = 0`.

#### `TS-ATT-003`: Late Punch-In Beyond Grace Threshold
- **Given:** Employee assigned `SHIFT_1900` (grace ends at 19:15 IST).
- **When:** Employee punches in at 19:35 IST.
- **Then:**
  - Punch-in succeeds (`200 OK`).
  - `isLate` is `true`.
  - `lateMinutes` is recorded as `35` (minutes elapsed beyond 19:00 start).

#### `TS-ATT-004`: Rejection of Duplicate Punch-In
- **Given:** Employee already has an `IN_PROGRESS` attendance record for `workDate = "2026-11-24"`.
- **When:** Employee calls `/api/attendance/punch-in` again.
- **Then:** Returns `409 Conflict` with error code `ATT_ALREADY_PUNCHED_IN`.

---

### 2.3 Cross-Midnight Date Integrity (`TS-DATE`)

#### `TS-DATE-001`: Graveyard Shift Date Anchoring
- **Given:** Employee punches in on `SHIFT_1900` at 18:50 IST on `2026-10-31`.
- **When:** Shift ends and employee punches out at 03:35 IST on `2026-11-01`.
- **Then:**
  - Attendance record `workDate` remains strictly `"2026-10-31"`.
  - `grossMinutes` reflects full $\sim 525$ minutes.
  - No attendance record is created for `"2026-11-01"`, leaving the new calendar date clean for the next evening's shift.

---

### 2.4 Hours Calculation & Final Status Evaluation (`TS-CALC`)

#### `TS-CALC-001`: Present Status ($\ge 7.5\text{ Hours Total Shift Time}$)
- **Given:** Shift duration with total elapsed (`grossMinutes`) of `470` minutes and total breaks of `40` minutes (`netWorkMinutes = 430 < 450`, while `grossMinutes = 470 >= 450`), plus exact boundary `grossMinutes = 450`.
- **When:** Employee punches out (`punchOut` normal or open-break auto-close).
- **Then:** Status evaluates from **total shift time (`grossMinutes`)** and transitions from `IN_PROGRESS` to **`P` (Present)** even when net work time is `< 450`.

#### `TS-CALC-002`: Half-Day Status ($5.0\text{ to } 7.5\text{ Hours Total Shift Time}$)
- **Given:** Shift with `grossMinutes = 320` and breaks of `40` minutes (`netWorkMinutes = 280 < 300`, while `300 <= grossMinutes < 450`), plus boundaries `grossMinutes = 300` and `449`.
- **When:** Employee punches out.
- **Then:** Status evaluates from **total shift time (`grossMinutes`)** and updates to **`HD` (Half Day)**.

#### `TS-CALC-003`: Absent Status ($< 5.0\text{ Hours Total Shift Time}$)
- **Given:** Shift with `grossMinutes = 260` (`netWorkMinutes = 240` with `20m` break, plus boundary `grossMinutes = 299`).
- **When:** Employee punches out.
- **Then:** Status evaluates from **total shift time (`grossMinutes`)** and updates to **`A` (Absent)**.

#### `TS-CALC-004`: Regularization & Break-Edit Evaluation Independence (`grossMinutes`-Driven)
- **Given:** Completed or regularized shift with `grossMinutes = 470` and initial break `20m` (`status = P`).
- **When:**
  - Admin directly regularizes punches (`POST /api/admin/attendance/regularize`) or approves an attendance regularization without explicit `status` override (`470m` gross, `40m` breaks); OR
  - Admin approves a break regularization (`ADD`/`EDIT`/`DELETE`) adding `30m` more break (`totalBreakMinutes = 50m`, `netWorkMinutes = 420m < 450`, `grossMinutes` still `470m`).
- **Then:** `totalBreakMinutes` and `netWorkMinutes` update cleanly in DB, and status evaluates strictly on `grossMinutes` so `status` stays **`P`** (never downgraded by added break minutes).

---

### 2.5 Unlimited Break Engine (`TS-BRK`)

#### `TS-BRK-001`: Start Break
- **Given:** Shift is in `WORKING` state.
- **When:** Employee clicks `[TAKE BREAK]`.
- **Then:**
  - New `hrm_break_records` row created with `breakStart = UTC timestamp` and `breakEnd = null`.
  - State transitions to `ON_BREAK`.

#### `TS-BRK-002`: Resume Work from Break
- **Given:** Break record started 22 minutes ago (`breakEnd = null`).
- **When:** Employee clicks `[BACK FROM BREAK]`.
- **Then:**
  - `breakEnd` is updated to current UTC timestamp.
  - `durationMinutes` is recorded as `22`.
  - Parent `hrm_attendance_records.totalBreakMinutes` increments by 22.
  - State returns to `WORKING`.

#### `TS-BRK-003`: Unlimited Consecutive Breaks
- **Given:** Employee takes 4 separate breaks during the shift (15m, 10m, 25m, 12m).
- **When:** Each break starts and ends properly.
- **Then:** 4 separate `BreakRecord` rows exist for the `attendanceRecordId`, and `totalBreakMinutes` evaluates to `62`.

#### `TS-BRK-004`: Auto-Close Break on Punch-Out
- **Given:** Employee is currently on break (`breakEnd = null`).
- **When:** Employee clicks `[PUNCH OUT]`.
- **Then:**
  - System executes a database transaction ending the active break at the current timestamp, computes its duration, updates `totalBreakMinutes`, and seals the shift with `lastPunchOut`.
  - Status evaluates correctly without leaving an orphaned open break.

---

### 2.6 Leave Management (`TS-LV`)

> **Note:** Legacy multi-type annual upfront quota scenarios (`CASUAL` / `SICK` / `PRIVILEGED`) are preserved below and marked **`[ARCHIVED]`** for historical reference; active behavior is governed by **Phase 9.5** scenarios (`TS-LV-006` through `TS-LV-010` and `TS-BAL-002`).

#### `TS-LV-001` *[ARCHIVED — Legacy Casual/Sick/Privileged]*: Submit Leave Application
- **Status:** `[ARCHIVED — Superseded by TS-LV-006 / Phase 9.5 (CASUAL replaced by single Paid Leave PAID)]`
- **Given:** Employee has no existing leave requests for `"2026-12-05"` to `"2026-12-07"`.
- **When:** Employee submits a `CASUAL` leave request for those dates with reason `"Family wedding"`.
- **Then:** `hrm_leave_requests` row created with `status = PENDING`.

#### `TS-LV-002`: Reject Overlapping Leave Application
- **Given:** A pending or approved leave request already exists for dates `"2026-12-05"` to `"2026-12-07"`.
- **When:** Employee submits another leave request covering `"2026-12-06"`.
- **Then:** Returns `409 Conflict` with `LV_OVERLAPPING_REQUEST`.

#### `TS-LV-003`: Admin Approval Auto-Marks Attendance
- **Given:** Leave request for `"2026-12-05"` to `"2026-12-05"` is `PENDING`.
- **When:** Admin approves the leave via `/api/admin/leaves/[id]/approve`.
- **Then:**
  - Leave status changes to `APPROVED`.
  - Attendance record for `"2026-12-05"` is automatically created/updated with `status = LV`.

#### `TS-LV-004` *[ARCHIVED — Legacy Annual Quota & Sick Reference]*: Dynamic Leave Types & Soft Deactivation
- **Status:** `[ARCHIVED — Superseded by TS-LV-009 / Phase 9.5; SICK is no longer seeded]`
- **Given:** Admin creates `BEREAVEMENT` (`5` days/yr, paid) and deactivates `SICK`.
- **When:** Employee applies for `BEREAVEMENT` vs deactivated `SICK`.
- **Then:** `BEREAVEMENT` succeeds (`201`); `SICK` fails (`400 LV_TYPE_INACTIVE`) while historical `SICK` records remain intact.

#### `TS-LV-005` *[ARCHIVED — Legacy Casual Quota Reference]*: Insufficient Balance Block & Unpaid Leave Bypass
- **Status:** `[ARCHIVED — Superseded by TS-LV-008 / Phase 9.5; CASUAL replaced by monthly Paid Leave PAID]`
- **Given:** Employee has `2` remaining `CASUAL` days and `0` balance on unpaid `LWP` (`isPaid = false`).
- **When:** Employee requests `3` `CASUAL` days vs `3` `LWP` days.
- **Then:** `CASUAL` fails (`400 LV_INSUFFICIENT_BALANCE`); `LWP` succeeds (`201`).

#### `TS-BAL-001` *[ARCHIVED — Legacy Casual/Privileged Annual Quota Rollover]*: Per-Employee Custom Quota, Adjustments & Carry-Forward Rollover
- **Status:** `[ARCHIVED — Superseded by TS-BAL-002 / Phase 9.5]`
- **Given:** Employee has `entitledDays = 15`, `used = 3`, `adjustedDays = 2` in `2026` on `PRIVILEGED` (`allowCarryForward = true`, `maxCarryForwardDays = 10`).
- **When:** Admin runs carry-forward rollover from `2026` to `2027` twice (idempotency check).
- **Then:** `2027` balance receives `carriedForwardDays = 10` (capped from `14` unused days) without double-counting on re-run.

#### `TS-LV-006` *(Active — Phase 9.5)*: 3-Month Probation Cutoff (`<= 15th` vs `> 15th` Joining Date) & `+1`/Month Credit
- **Given:**
  - Employee A has `dateOfJoining = "2026-11-15"` (`<= 15th`).
  - Employee B has `dateOfJoining = "2026-11-16"` (`> 15th`).
- **Then:**
  - For **Employee A**: 3-month probation covers Nov, Dec, Jan (`0` accrued in `2026` and `Jan 2027`); accrual begins **`2027-02-01`** (`Feb = 1`, `Mar = 2`, ..., `Dec = 11`).
  - For **Employee B**: Nov does not count; 3-month probation covers Dec, Jan, Feb (`0` accrued through `Feb 2027`); accrual begins **`2027-03-01`** (`Mar = 1`, `Apr = 2`, ..., `Dec = 10`).

#### `TS-LV-007` *(Active — Phase 9.5)*: Cross-Month Leave Projection (`Nov 29 – Dec 1`), Immediate Deduction & Cancel Restoration
- **Given:** Today is `"2026-11-28"`, employee started accruing in Oct 2026 (`2` Paid Leaves accrued through Nov 2026, `3` cumulative by Dec 1).
- **When:** Employee applies for `PAID` leave spanning `2026-11-30` to `2026-12-02` (3 weekdays, `endDate` in Dec) vs `2026-11-25` to `2026-11-27` (3 weekdays strictly within Nov).
- **Then:**
  - The Nov-only 3-day request fails (`400 LV_INSUFFICIENT_BALANCE`).
  - The Nov–Dec 3-day request succeeds (`PENDING`), reserves `pendingDays = 3` immediately, and rejects a second request until cancelled or newly accrued.
  - Cancelling restores availability; Admin approving marks weekday attendance as `LV` and records `usedDays = 3`.

#### `TS-LV-008` *(Active — Phase 9.5)*: Missing `dateOfJoining` Safety Guard & UI Notice
- **Given:** Employee has `dateOfJoining = null` in CRM `users`.
- **When:** Employee loads `/leaves` (`GET /api/leaves`) and attempts to submit Paid Leave.
- **Then:** Accrued `PAID` balance is `0`, `hasJoiningDate = false`, `/leaves` renders the contact-Admin notice, and Paid Leave submission fails with `LV_INSUFFICIENT_BALANCE`.

#### `TS-LV-009` *(Active — Phase 9.5)*: Admin Leave Type Edit Modal (Carry-Forward Toggle) & `/leaves` Inactive Filter
- **Given:** `PAID` leave exists with `allowCarryForward = false`.
- **When:** Admin clicks **Edit** in `AdminLeaveTypesManager` to enable `allowCarryForward = true` with `maxCarryForwardDays = 5` (`PATCH /api/admin/leave-types/[id]`), or disables a custom leave type (`isActive = false`).
- **Then:** Updated carry-forward rules persist immediately; inactive leave types are hidden from balance cards on `/leaves` and blocked for new submissions (`400 LV_TYPE_INACTIVE`).

#### `TS-LV-010` *(Active — Phase 9.5)*: Seeded `PAID`-Only Workflow & Unpaid Custom Leave Bypass
- **Given:** Database is seeded with `PAID` (`Paid Leave`) only; Admin optionally creates an unpaid `LWP` (`isPaid = false`) type.
- **When:** Employee applies for `PAID` (with accrued balance) and `LWP` (`0` accrued).
- **Then:** Both succeed; `PAID` enforces monthly accrued balance while `LWP` bypasses the balance ceiling.

#### `TS-BAL-002` *(Active — Phase 9.5 / Decision 12 FY)*: Monthly Accrued Carry-Forward Rollover & Manual Admin Adjustments
- **Given:** Employee earned `1` Paid Leave in `FY 2026–27` (joined Nov 16, 2026 -> starts Mar 2027), Admin granted `adjustedDays = 2` (`3` total unused), and `PAID` has `allowCarryForward = true`, `maxCarryForwardDays = 5`.
- **When:** Admin runs carry-forward rollover from `FY 2026–27` (`2026`) to `FY 2027–28` (`2027`) twice (idempotency check).
- **Then:** `FY 2027–28` receives `carriedForwardDays = 3`, layered cleanly on top of `FY 2027–28`'s monthly `+1` Paid Leave accrual starting April 2027.

#### `TS-LV-011` *(Active — Financial Year Apr–Mar, Decision 12)*: Financial Year Cycle, Jan–Mar Inclusion & Cross-FY Split (`Mar 30 – Apr 2`)
- **Given:** Employee joined `"2025-01-01"`.
- **When:**
  1. Checking IST Financial Year on `"2027-01-15"`, `"2027-03-31"`, and `"2027-04-01"`.
  2. Submitting Paid Leave on `"2027-01-04"`–`"2027-01-05"` (`2` days) and cross-FY `"2027-03-30"`–`"2027-04-02"` (`4` weekdays).
- **Then:**
  - `"2027-01-15"` and `"2027-03-31"` resolve to `FY 2026–27` (`2026`, `fyMonth = 10` & `12`), while `"2027-04-01"` starts `FY 2027–28` (`2027`, `fyMonth = 1`).
  - January 2027 leaves deduct from `FY 2026–27`, and `"2027-03-30"`–`"2027-04-02"` splits `2` days against `FY 2026–27` (`Mar 30–31`) and `2` days against `FY 2027–28` (`Apr 1–2`).

---

### 2.7 Admin Regularization & Audit Trail (`TS-REG`)

#### `TS-REG-001`: Admin Attendance Modification with Audit Log
- **Given:** Employee's record shows `status = A` (punch-out was missed).
- **When:** Admin edits punch-out time to 03:30 IST, sets status `P`, and enters explanation `"Home power cut verified with team lead"`.
- **Then:**
  - Record is updated: `isRegularized = true`.
  - `hrm_attendance_audit_logs` record is created containing `adminId`, `previousValues`, `newValues`, and `reason`.

#### `TS-REG-002`: Rejection of Regularization Without Reason
- **When:** Admin attempts to edit attendance with an empty or whitespace reason.
- **Then:** Returns `400 Bad Request` with `ADM_REGULARIZATION_REASON_REQUIRED`.

---

### 2.8 Single Sign-On (SSO) Bridge (`TS-SSO`)

#### `TS-SSO-001`: Generate Valid SSO Token
- **Given:** Employee is authenticated in HRM.
- **When:** Employee requests SSO bridge URL via `/api/auth/sso/token`.
- **Then:** Returns signed JWT containing `userId`, `email`, `exp = now + 60s`, and `iss = "capital-bridge-hrm"`.

#### `TS-SSO-002`: CRM Token Verification & Session Creation
- **Given:** Valid 60-second token generated by HRM with `SHARED_SSO_SECRET`.
- **When:** CRM `/api/auth/sso?token=<jwt>` is called.
- **Then:** Token signature is verified, user active status is confirmed, NextAuth session cookie is issued, and client is redirected to `/dashboard`.

#### `TS-SSO-003`: Rejection of Expired or Tampered Token
- **When:** CRM receives an SSO token older than 60 seconds or signed with an incorrect secret.
- **Then:** Returns `401 Unauthorized` and does not issue a session cookie.

---

### 2.9 Stale Shift Protection (`TS-STALE`)

#### `TS-STALE-001`: *[Updated by `TS-STALE-002` — Legacy 16-Hour Reference]* Forgotten Punch-Out Anomaly
- **Status:** `[ARCHIVED — Superseded by TS-STALE-002 / Decision 14 (shiftEnd + 3h dynamic threshold)]`
- **Given:** Attendance record has `firstPunchIn` 17 hours ago and `lastPunchOut = null`.
- **When:** Scheduled maintenance check or daily cron evaluates active records.
- **Then:**
  - Record status transitions to `ANOMALY_STALE`.
  - Record is highlighted on Admin Live Roster for immediate regularization.

#### `TS-STALE-002` *(Active — Decision 14)*: Dynamic Per-Shift Stale Cutoff (`shiftEnd + 3h`) & Edge Cases
- **Case A (Standard 9h shift boundary):** Employee assigned `SHIFT_1900` (`19:00` start, `durationMins = 540` → ends `04:00 IST`) punches in at `19:00 IST` on `2026-12-07`.
  - At `06:59 IST` on `2026-12-08` (2h59m after shift end), record stays `IN_PROGRESS`.
  - At `07:01 IST` on `2026-12-08` (3h01m after shift end = 12h01m from scheduled start), `markStaleShifts` and `resolveOrCloseStaleActiveAttendance` transition status to `ANOMALY_STALE` with `lastPunchOut = null`.
- **Case B (Early arrival grace `BR-IST-002`):** Same `SHIFT_1900` employee punches in 90 mins early at `17:30 IST`.
  - At `06:00 IST` next morning (12h30m elapsed since `firstPunchIn`, but only 2h after `04:00` shift end), record MUST remain `IN_PROGRESS`. It transitions to `ANOMALY_STALE` only after `07:00 IST`.
- **Case C (Custom shift duration & active break):** Employee on a custom 10-hour shift (`17:00`, `durationMins = 600` → ends `03:00 IST`) is `ON_BREAK` with an unclosed break past `06:01 IST`.
  - System transitions the record to `ANOMALY_STALE` without losing the open break record; Admin or approved regularization later closes the break cleanly at regularized `lastPunchOut`.
- **Case D (Unshifted fallback):** Attendance record with `shiftId = null` falls back to `firstPunchIn + 12 hours` (`720` mins).

---

### 2.10 Role Isolation, Shift Exclusion & Admin Dashboard (`TS-ROLE` / `TS-ADM-DASH`)

#### `TS-ROLE-001`: Backend & Frontend Isolation of Personal Attendance for `ADMIN` / `OWNER`
- **Given:** Authenticated user has `role.code = "ADMIN"` (or `"OWNER"`).
- **When:**
  1. User calls `GET /api/attendance/today`, `POST /api/attendance/punch-in`, `POST /api/attendance/punch-out`, `POST /api/attendance/break/start`, `POST /api/attendance/break/end`, or `GET /api/attendance/monthly`.
  2. `ADMIN` loads `/dashboard` in the browser.
- **Then:**
  - All personal attendance API routes return `403 Forbidden` with `ATT_ROLE_NOT_ELIGIBLE`.
  - `/dashboard` renders `<AdminDashboard />` and does NOT render `PunchCard` or `AttendanceCalendar`.
  - `BROKER` and `ACCOUNTANT` continue receiving `200 OK` and rendering the Employee Portal (`PunchCard` + `AttendanceCalendar`).

#### `TS-ROLE-002`: `ADMIN` Shift Exclusion & `ACCOUNTANT` Manual-Only Shift Policy
- **Given:** Active users exist with roles `BROKER`, `ACCOUNTANT`, `ADMIN`, and `OWNER`.
- **When:** `ensureDefaultShiftAssignments()`, `prisma/seed.ts`, and `GET /api/admin/shifts` execute.
- **Then:**
  - Unassigned `BROKER` users receive default `SHIFT_1830` assignments; `ACCOUNTANT` users do NOT receive auto-assigned `SHIFT_1830` (assigned manually in `/admin/shifts`).
  - `ADMIN` and `OWNER` users have zero rows in `hrm_employee_shifts`, are excluded from `/admin/shifts` employee selectors and `Active Employees` counts.

#### `TS-ROLE-003`: Attendance & Dashboard Role Scoping (`BROKER` + `ACCOUNTANT` Only)
- **Given:** Shared CRM `roles` table contains `ADMIN`, `OWNER`, `BROKER`, `ACCOUNTANT`, and legacy `DISPATCHER`/`OPERATIONS` rows.
- **When:** Admin loads `/dashboard` or `GET /api/admin/attendance`.
- **Then:**
  - Only `BROKER` and `ACCOUNTANT` appear in `filtersMeta.roles` and selectable role dropdowns (`BROKER` selected by default).
  - Querying `roleCodes=ADMIN`, `OWNER`, `DISPATCHER`, or `OPERATIONS` is rejected (`400 VALIDATION_ERROR`).

#### `TS-ADM-DASH-001`: Admin Dashboard KPI Cards, Donut Chart, Present Today & Break Summaries, and Request Previews
- **Given:** Active brokers: 2 `WORKING`, 1 `ON_BREAK` (active break 12m + 1 prior 10m break), 1 `P`, 1 `HD` (late 25m), 1 `LV`, 1 `ANOMALY_STALE`, 2 `OFFLINE`; plus 3 `PENDING` leaves and 4 `PENDING` regularization requests.
- **When:** `ADMIN` loads `/dashboard`.
- **Then:**
  - 6 KPI cards render: `Working = 2` (strictly `WORKING`, excludes `ON_BREAK` and punched-out), `On Break = 1`, `Late Today = 1`, `On Leave = 1`, `Present Today = 6` (all punched-in employees including `ANOMALY_STALE`, excluding `LV`/`WO`/`A`), `Absent = 2`.
  - Donut chart center displays `9` (total active employees); slices show `Present = 6` (`WORKING` + `ON_BREAK` + `P` + `HD` + `ANOMALY_STALE`), `On Leave = 1`, and `Absent = 2` (`OFFLINE` + `A`).
  - **Currently Working** card displays aliases strictly for the `2` `WORKING` employees (excluding `ON_BREAK`, `P`, `HD`, `ANOMALY_STALE`).
  - **Currently on Breaks** card shows the 1 employee on break with a live-ticking timer.
  - **Present Today** & **Daily Break Summary** render side-by-side tables:
    - **Present Today** lists all `6` punched-in employees with **Agent**, **Status** (`Working`, `On Break`, `Punched Out`, `Half Day`, `Stale`), and **Shift Time** (total elapsed/gross shift duration above `punchIn → punchOut`/`Live`/`Stale`, without subtracting breaks; `ANOMALY_STALE` falls back to `grossMinutes`).
    - **Daily Break Summary** lists **strictly** the `1` employee who took at least one break (`entry.breaks.length > 0`, omitting `0`-break agents) with **Agent**, **No. of Breaks** (`2`), and **Total Duration** (`22m` live).
  - **Pending Leave Requests** and **Pending Regularization Requests** cards each show strictly the **2 latest** `PENDING` items (`createdAt DESC`) with `View All` links to `/admin/leaves` and `/admin/regularizations`.
  - Edge case: When `totalEmployees = 0`, Donut chart renders empty-state ring cleanly with `0` center count and zero `NaN` errors; when `user.alias` is `null`, falls back cleanly to `user.name`.

#### `TS-ADM-POLL-001`: Near Real-Time Silent Polling (`3s` Visible + Focus Refresh)
- **Given:** Operator has `/dashboard` (`AdminDashboard`) or `/admin/attendance` (`LiveRosterTable`) open in an active visible tab.
- **When:** `3000ms` elapses or window regains `focus` / `visibilitychange`.
- **Then:** Component issues a silent background `fetch(..., { cache: 'no-store' })` without re-triggering loading spinners so state transitions (`Working` ↔ `Currently on Breaks` ↔ `Punched Out`) reflect within ~3 seconds seamlessly.

#### `TS-NAV-RESP-001`: Responsive `< 1000px` Navbar Hamburger Drawer
- **Given:** Any signed-in user (`BROKER`, `ACCOUNTANT`, `HR`, `ADMIN`) renders `Navbar`.
- **Then:** Desktop nav uses `hidden min-[1000px]:flex`, while viewports `< 1000px` show the `min-[1000px]:hidden` Menu button; opening it displays `[data-testid="mobile-nav-drawer"]` with **strictly** that user's permitted page links (including pending badges) and closes on link click (`[Open CRM]` and `UserAvatarDropdown` stay outside the drawer).

#### `TS-ADM-TL-JITTER-001`: Timeline Hover Boundary Tooltip Stability (`ShiftTimelineBar`)
- **Given:** Compact `ShiftTimelineBar` rendered inside a scrollable table (`LiveRosterTable`).
- **When:** User hovers on a segment boundary or during live 1s `nowMs` updates.
- **Then:** The `[role="tooltip"]` renders via a `document.body` fixed portal (`hoveredSegId` state) without wrapping `space-y-*` margins or duplicate native `title` popups, so the bar height/row position never shifts and hover state does not flicker.

---

### 2.11 Post-Midnight Operational Date, Roster Timeline & Calendar Updates (`TS-DATE`, `TS-ADM-TL`, `TS-ATT-CAL`)

#### `TS-DATE-002`: Post-Midnight Operational Date Rollover (`resolveOperationalWorkDate`)
- **Case A (Running open shift past midnight):** Current time is `2026-12-08 01:30 IST` (Saturday morning after Friday `2026-12-07` night shift). Dec 7 has `IN_PROGRESS` shifts and Dec 8 has none.
  - Calling `GET /api/admin/attendance` without `?date` resolves `workDate = "2026-12-07"` and `isWeekend = false`.
- **Case B (Post-shift morning wrap-up window, all shifts closed):** Current time is `2026-12-08 06:00 IST`. All Dec 7 shifts punched out at `04:00 IST` (0 open shifts), Dec 8 has no shifts yet.
  - Because IST hour `< 12:00`, default `workDate` stays `"2026-12-07"` so Admin reviews the finished night shift all morning.
- **Case C (Afternoon rollover / first punch of new day):** After `12:00 IST` on `2026-12-08` (or earlier if an employee punches in for `2026-12-08`), default `workDate` rolls to `"2026-12-08"`.
- **Case D (Explicit date picker override):** Calling `GET /api/admin/attendance?date=2026-12-08` at `01:30 IST` strictly returns `"2026-12-08"`.

#### `TS-ADM-TL-001`: Restructured `/admin/attendance` Timeline Table & Hover Durations
- **Given:** Employee punched in `19:00`, took Break #1 `21:00–21:20` (20m) and Break #2 `00:30–00:50` (20m), and punched out `04:00` (`gross = 540m`, `break = 40m`, `net = 500m`, `P`).
- **When:** Admin opens `/admin/attendance`.
- **Then:**
  - Top KPI cards are absent from `/admin/attendance`; column header remains **`Work Time`**, and rows show Alias | Status | Timeline Bar | Work Time (`9h 0m 0s` total shift span, not break-subtracted `8h 20m`) | Total Breaks (`2`) | Total Break Time (`40m`) | Actions (`Regularize`, `Audit`).
  - Timeline bar renders proportional segments (`[19:00–21:00 work]`, `[21:00–21:20 break red]`, `[21:20–00:30 work]`, `[00:30–00:50 break red]`, `[00:50–04:00 work]`), and hovering each segment reveals IST start–end and duration.
  - Edge cases: Active `IN_PROGRESS` shift computes live elapsed total shift time & break minutes (`ON_BREAK` does not freeze `Work Time`) up to `now`; shift with 0 breaks renders 100% solid work bar; punch-out while on break extends final red break segment to 100% right edge; `OFFLINE`/`LV`/`WO` rows show `0s` + muted placeholder without broken bars.

#### `TS-ADM-TL-002`: Admin Employee Calendar Modal & `DayDetailModal` Timeline
- **Given:** Admin clicks an employee's alias in `/admin/attendance`.
- **When:** `GET /api/admin/attendance/employee/[userId]/monthly?month=2026-12` is called.
- **Then:**
  - `ADMIN` receives `200 OK` with that employee's monthly calendar (`BROKER` calling this endpoint receives `403 AUTH_FORBIDDEN`; targeting an `ADMIN`/`OWNER` user rejects with `403 ATT_ROLE_NOT_ELIGIBLE`).
  - Clicking any worked/stale day in either the Employee Dashboard calendar or Admin Employee Calendar modal opens `DayDetailModal` displaying `<ShiftTimelineBar />` above the itemized break list.

#### `TS-ATT-CAL-001`: Calendar Day Cell Punch-In / Punch-Out Timestamps
- **Given:** Monthly calendar contains:
  - Day 1: `ANOMALY_STALE` with `firstPunchIn = 18:55 IST`, `lastPunchOut = null`
  - Day 2: `A` (absent weekday, no punches)
  - Day 3: `P` with `firstPunchIn = 18:50 IST`, `lastPunchOut = 03:35 IST`
  - Day 4: `WO` (weekend) and Day 5: `LV` (approved leave)
- **When:** `AttendanceCalendar` renders.
- **Then:**
  - Day 3 displays `18:50 - 03:35`; Day 1 (`STALE`) displays `18:55 - --:--`; Day 2 (`A`) displays `--:--`; `WO` and `LV` remain clean without `--:--` clutter.

---

### 2.12 Employee Regularization Requests & `/admin/regularizations` (`TS-REQ-REG`)

#### `TS-REQ-REG-001`: Submit Regularization for `ANOMALY_STALE` Shift & Admin Approval
- **Given:** Broker has an `ANOMALY_STALE` shift on `2026-12-06` (`firstPunchIn = 19:00 IST`, `lastPunchOut = null`, optional open break at `01:00 IST`).
- **When:**
  1. Broker clicks `2026-12-06` in calendar `DayDetailModal`, proposes `19:00`–`04:00 IST`, enters reason `"Internet outage before punch-out"`, and submits `POST /api/regularizations`.
  2. Admin sees pending badge increment in `Navbar`, opens `/admin/regularizations`, and clicks `[Approve]`.
- **Then:**
  - Request is created with `status = PENDING`.
  - On Admin approval inside `prisma.$transaction`: any open break is closed at `04:00 IST`, `hrm_attendance_records` updates `lastPunchOut`, `grossMinutes`, `totalBreakMinutes`, `netWorkMinutes`, `status = P`, `isRegularized = true`; an immutable `hrm_attendance_audit_logs` record is created (`actorId`, `previousValues`, `newValues`, `reason`); request transitions to `APPROVED` (`reviewedBy`, `reviewedAt`).

#### `TS-REQ-REG-002`: Submit Regularization for Unpunched Absent (`A`) Weekday
- **Given:** Broker missed punching in on `2026-12-04` (`status = A`, `attendanceRecordId = null`).
- **When:** Broker submits `POST /api/regularizations` for `workDate = "2026-12-04"` proposing `18:55`–`03:30 IST`, and Admin approves on `/admin/regularizations`.
- **Then:**
  - Creates new `hrm_attendance_records` row for `("2026-12-04")` with `isRegularized = true` and `status = P` (or `HD` if 5–7.5h), and writes `AttendanceAuditLog` with `previousValues: { existed: false, status: "OFFLINE" }`.

#### `TS-REQ-REG-003`: Regularization Request Validation, Duplicate & Ownership Edge Cases
- **When / Then:**
  - Blank or whitespace reason → `400 REG_EMPTY_REASON`.
  - `requestedPunchOut <= requestedPunchIn` → `400 REG_INVALID_TIME_RANGE`.
  - `workDate > todayIST` (future date) → `400 REG_FUTURE_DATE_FORBIDDEN`.
  - Submitting a second `PENDING` request for the same `(userId, workDate)` → `409 REG_DUPLICATE_PENDING`.
  - Re-submitting after previous request was `REJECTED` or `CANCELLED` → `201 Created`.
  - Employee cancelling own `PENDING` request (`POST /api/regularizations/[id]/cancel`) → `200 CANCELLED`; cancelling another employee's request → `403 REG_FORBIDDEN`; cancelling already `APPROVED` request → `400 REG_INVALID_STATE`.
  - `ADMIN` or `OWNER` submitting `POST /api/regularizations` → `403 ATT_ROLE_NOT_ELIGIBLE`; `BROKER` calling `/api/admin/regularizations/*` → `403 AUTH_FORBIDDEN`.

#### `TS-REQ-REG-004`: Admin Rejection & Optional Time Override on Approval
- **Given:** Pending regularization request exists.
- **When:**
  1. Admin rejects without `adminNotes` → `400 REG_EMPTY_REASON`.
  2. Admin rejects with `adminNotes = "No shift log verified"` → `200 REJECTED`, `hrm_attendance_records` untouched.
  3. Admin approves another request while adjusting `requestedPunchOut` in the approval modal → `hrm_attendance_records` and `AttendanceAuditLog` record the Admin-verified final timestamps.

---

### 2.13 CRM-Synced IP Restriction Middleware & Backend/SSR Guards (`TS-IP`)

#### `TS-IP-001`: CIDR/Exact IP Matching, Explicit Disable Priority & Loopback Defaults
- **Given:** `allowed_ips` contains active `"103.163.224.78"` and `"192.168.1.0/24"`, and disabled `"203.0.113.50"` (`isActive = false`).
- **When / Then:**
  - `BROKER` from `"103.163.224.78"` or `"192.168.1.42"` (or `"::ffff:103.163.224.78"`) → permitted (`true`).
  - `BROKER` from `"203.0.113.50"` or `"99.99.99.99"` → blocked (`false`).
  - Explicitly disabling `"127.0.0.1"` (`isActive = false`) blocks `"127.0.0.1"` and `"::1"` even in local/test runs unless the user holds bypass permission.
  - `ADMIN` or any role granted `'settings:ip-restrictions'` in `role_permissions` → permitted (`true`) from any IP.

#### `TS-IP-002`: Login & Direct `/api/auth/login` IP Gate
- **When:** A non-remote `BROKER` tries to sign in via NextAuth Credentials (`src/lib/auth.ts`) or `POST /api/auth/login` with `x-forwarded-for: 99.99.99.99`.
- **Then:** Login is rejected with `AUTH_UNAUTHORIZED_IP` (`403` on `/api/auth/login`); the same broker from an active whitelisted IP succeeds (`200`).

#### `TS-IP-003`: Active Session SSR Layout & Middleware Exemption (`/ip-blocked`)
- **Given:** An already signed-in `BROKER` moves to unauthorized IP `"99.99.99.99"`.
- **When / Then:**
  - Server layouts (`(portal)/layout.tsx` and `(admin)/layout.tsx`) redirect to `/ip-blocked?ip=99.99.99.99`.
  - `src/middleware.ts` allows `/ip-blocked`, `/api/auth/slo`, and `/api/health` without redirect loops while protecting app routes.

#### `TS-IP-004`: Backend API Boundary IP Enforcement (`403 IP_RESTRICTED`)
- **When:** Any authenticated API handler guarded by `requireAuthenticatedUser()`, `requireAttendanceParticipantUser()`, `requireLeaveApplicantUser()`, `requireAdminUser()`, or `GET /api/auth/sso/token` receives a request from an unauthorized IP (`99.99.99.99`) for a non-bypass user.
- **Then:** Backend rejects with HTTP `403` (`error.code = "IP_RESTRICTED"`) — never relying on frontend redirects alone.

---

### 2.14 Admin Calendar Regularization & Break Regularization (`TS-ADM-CAL-REG`, `TS-BRK-REG`)

#### `TS-ADM-CAL-REG-001`: Admin Direct Regularization from Employee Monthly Calendar Modal
- **Given:** Admin opens `EmployeeCalendarModal` for a broker and clicks a day cell (`A`, `P`, `HD`, `ANOMALY_STALE`, `IN_PROGRESS`, or `LV`/`WO`) to open `DayDetailModal`.
- **When / Then:**
  - `DayDetailModal` hides the employee request button and shows Admin **`Regularize Attendance & Breaks`** trigger (with taller summary cards and auto-expanding card layout without internal scrollbars in both Admin and non-Admin panels).
  - Clicking **`Regularize Attendance & Breaks`** opens `<AttendanceEditModal />` pre-filled with that day's punches, breaks, and status (`POST /api/admin/attendance/regularize`), updates the DB inside a transaction, and refreshes the calendar immediately.
  - Security gate: non-admin (`BROKER`/`ACCOUNTANT`) calling `POST /api/admin/attendance/regularize` continues to receive `403 AUTH_FORBIDDEN`.

#### `TS-BRK-REG-001`: Employee Break Regularization Request (`ADD` / `EDIT` / `DELETE`) on Closed & `ANOMALY_STALE` Shifts
- **Given:** Broker worked `19:00–04:00` (`P` or `ANOMALY_STALE`) with an unclosed or inaccurate break (`Break #1: 21:00 -> null`).
- **When:** Broker opens `DayDetailModal`, selects **Request Break Regularization**, chooses `EDIT` (setting `21:00–21:25`) or `ADD` (`01:00–01:15`), enters reason, submits `POST /api/break-regularizations`, and Admin approves on Tab 2 (`Break Requests`) of `/admin/regularizations`.
- **Then:** `hrm_break_records` syncs inside `prisma.$transaction`, `totalBreakMinutes` and `netWorkMinutes` recalculate cleanly, immutable field-level rows are written to `hrm_attendance_audit_logs` (`category = "BREAK"`, `actorId`, `changedByRole`, `fieldChanged`, `oldValue`, `newValue`), and `<ShiftTimelineBar />` + *Itemized Break Audit Trail* reflect the updated break.

#### `TS-BRK-REG-002`: Separate Break Regularization During Active `IN_PROGRESS` Shift
- **Given:** Broker is currently `IN_PROGRESS` (punched in `18:30 IST`, `lastPunchOut = null`) and wants to log or correct a break mid-shift.
- **When:**
  - Broker submits `POST /api/break-regularizations` (`action = ADD` or `EDIT` or `DELETE` with `requestedBreakStart = "20:00 IST"`, `requestedBreakEnd = "20:20 IST"`), and Admin approves.
  - Conversely, submitting **Attendance Regularization** (`POST /api/regularizations`) on an `IN_PROGRESS` shift for missing punch-out continues to be rejected (`400 ATT_SHIFT_STILL_ACTIVE` / `REG_INVALID_STATE`) until punched out or `ANOMALY_STALE` — confirming Attendance & Break flows are strictly distinct.
- **Then:** Approval keeps `status = IN_PROGRESS` and `lastPunchOut = null`, adds/edits/removes the target row in `hrm_break_records`, updates `totalBreakMinutes = 20`, sets `isRegularized = true`, and writes an immutable `BREAK` field-level row to `hrm_attendance_audit_logs`.

#### `TS-BRK-REG-003`: Break Validation, Field-Level Audit Ledger & Backend Security Gates
- **When / Then:**
  - `requestedBreakEnd <= requestedBreakStart` (`ADD` / `EDIT`) → `400 REG_INVALID_BREAK_RANGE`.
  - Break outside `[firstPunchIn, lastPunchOut]` (or `< firstPunchIn` / future on `IN_PROGRESS`) → `400 REG_BREAK_OUT_OF_BOUNDS`.
  - Overlapping an existing break on the same shift → `400 REG_OVERLAPPING_BREAKS`.
  - Duplicate `PENDING` break request for the same `(userId, breakRecordId)` or identical `ADD` → `409 REG_DUPLICATE_PENDING`.
  - Non-admin attempting `POST /api/admin/break-regularizations/[id]/approve`, `POST /api/admin/attendance/regularize`, or `GET /api/admin/audit-logs` → `403 AUTH_FORBIDDEN`.
  - `ADMIN` (or permitted `attendance:edit` actor) performing a direct edit or approving/rejecting any Attendance or Break request writes **one immutable `hrm_attendance_audit_logs` row per actually changed field** (minute-precision comparison, no false diffs from sub-minute truncation, no derived `Total Break Minutes` row when break intervals changed, and mandatory `reason` on rejections even when `attendanceRecordId` is null) recording `actorId` (actor user ID), `changedByRole`, `employeeId`, `category`, `source` (`DIRECT_EDIT` | `REQUEST_APPROVAL` | `REQUEST_REJECTION`), `workDate`, `fieldChanged`, `oldValue`, `newValue`, `reason`, and `createdAt`; `GET /api/admin/audit-logs` exposes these strictly read-only with no update/delete endpoints.

#### `TS-BRK-REG-004`: Admin Direct Break Editing in `AttendanceEditModal` & 2-Tab `/admin/regularizations`
- **Given:** Admin opens `AttendanceEditModal` (from `/admin/attendance` OR Employee Calendar `DayDetailModal`), or opens `/admin/regularizations`.
- **When:**
  1. Admin adds/modifies/removes break intervals inside `AttendanceEditModal` and saves.
  2. Admin views `/admin/regularizations` Tab 1 (**Regularization Requests**, displaying Attendance Regularizations and Break Regularizations side-by-side in separate columns) and switches to Tab 2 (**Audit History (Read-Only)**).
- **Then:** Direct save atomically syncs `hrm_break_records` + writes field-level `hrm_attendance_audit_logs` rows; Tab 2 displays timestamp, employee, actor name + role, category badge (`ATTENDANCE`/`BREAK`), field changed, original value, new value, and reason with zero edit/delete actions.

---

### 2.15 Leave & Leave Balance Audit Pipeline + Granular HRM RBAC (`TS-LV-AUD`, `TS-RBAC-HRM`)

#### `TS-LV-AUD-001`: Leave Request Approval & Rejection Audit Logging (`LEAVE`)
- **Given:** Employee (`BROKER`) submits a `PENDING` Paid Leave request for `2026-12-10` to `2026-12-11` (`2` working days).
- **When:**
  1. Reviewer (`ADMIN` or role granted `leave:approve`) approves via `POST /api/admin/leaves/[id]/approve` (with optional `adminNotes`).
  2. Another `PENDING` leave request is rejected via `POST /api/admin/leaves/[id]/reject` (requiring non-empty `adminNotes`; blank reason → `400 LV_EMPTY_REASON` and zero audit rows).
- **Then:**
  - Approval marks weekdays `LV` and atomically writes an immutable `hrm_attendance_audit_logs` row with `category = "LEAVE"`, `source = "REQUEST_APPROVAL"`, `actorId = reviewer.id`, `changedByRole`, `employeeId`, `attendanceRecordId = null`, `workDate = startDate`, `oldValue` summarizing `PENDING (PAID: 2026-12-10 -> 2026-12-11, 2d)`, `newValue = "APPROVED"`, and `reason`.
  - Rejection writes an immutable `hrm_attendance_audit_logs` row with `category = "LEAVE"`, `source = "REQUEST_REJECTION"`, `newValue = "REJECTED"`, and `reason = adminNotes` (attempting duplicate rejection on an already-reviewed request fails `400 LV_INVALID_STATUS` with zero duplicate audit rows).

#### `TS-LV-AUD-002`: Manual Leave Balance Adjustment Mandatory Reason & Exact-Change Audit Logging (`LEAVE_BALANCE`)
- **Given:** Employee has `LeaveBalance` for FY `2026` (`adjustedDays = 0`).
- **When / Then:**
  - Submitting `PUT /api/admin/leave-balances/adjust` with empty/whitespace `notes` → `400 LV_EMPTY_REASON` (zero DB update, zero audit rows); `AdminLeaveBalancesManager` modal enforces mandatory reason.
  - Submitting an adjustment changing `adjustedDays` from `0` to `2.5` with `notes = "Comp-off granted for weekend migration"` → `200 OK`, updates balance, and writes one `hrm_attendance_audit_logs` row (`category = "LEAVE_BALANCE"`, `source = "DIRECT_EDIT"`, `actorId`, `changedByRole`, `employeeId`, `fieldChanged = "PAID Adjusted Days (FY 2026)"`, `oldValue = "0d"`, `newValue = "2.5d"`, `reason`).
  - Edge case (No-op save): Re-saving identical `adjustedDays` / `entitledDays` (e.g., changing only `notes` or identical values) does NOT write false diff rows for unchanged numeric fields.

#### `TS-LV-AUD-003`: Carry-Forward Rollover Audit Logging & Idempotency (`CARRY_FORWARD`)
- **Given:** Active employees have unused FY `2025` carry-forward-eligible leave (`4d` for Employee A, `0d` for Employee B).
- **When:** Reviewer (`leave:manage-balances`) runs `POST /api/admin/leave-balances/carry-forward` (`2025 -> 2026`), and then re-runs the exact same rollover immediately afterward.
- **Then:**
  - First run writes a `LEAVE_BALANCE` (`source = "CARRY_FORWARD"`) audit log row ONLY for Employee A (`0d -> 4d`, `actorId`, `changedByRole`) — skipping Employee B (`0d -> 0d` unchanged).
  - Second idempotent run detects `prevCarried === carried` and writes **zero** duplicate audit rows.

#### `TS-LV-AUD-004`: `/admin/leaves` 4-Tab UI & Audit History Scoping
- **Given:** Audit ledger contains both `ATTENDANCE`/`BREAK` rows and `LEAVE`/`LEAVE_BALANCE` rows.
- **When:** Permitted user (`leave:audit-log`) switches to the **`Audit History`** tab on `/admin/leaves`.
- **Then:** `/admin/leaves` queries `GET /api/admin/audit-logs?category=LEAVE_ALL` (or `LEAVE,LEAVE_BALANCE`), rendering only Leave & Leave Balance audit rows (with `LEAVE` / `LEAVE_BALANCE` filter pills, search, actor + role badge, before/after values, and mandatory reason), cleanly separated from `/admin/regularizations` (`ATTENDANCE` + `BREAK`).

#### `TS-RBAC-HRM-001`: CRM-Synced Live Permission Enforcement Across Regularization, Leave & Audit APIs
- **Given:** Non-admin role (e.g., custom `HR` or `BROKER`) with varying combinations of `attendance:view-all`, `attendance:edit`, `attendance:audit-log`, `leave:approve`, `leave:manage-balances`, `leave:manage-types`, and `leave:audit-log` in `role_permissions`.
- **When / Then:**
  - Missing `attendance:edit` → `403 AUTH_FORBIDDEN` on `/api/admin/regularizations/**`, `/api/admin/break-regularizations/**`, and `/api/admin/attendance/regularize`.
  - Holding `attendance:edit` → `200 OK` on both regularization queue approval/rejection AND direct `AttendanceEditModal` (`POST /api/admin/attendance/regularize`).
  - Missing `leave:approve` → `403` on `/api/admin/leaves/**`; missing `leave:manage-balances` → `403` on `/api/admin/leave-balances/**`; missing `leave:manage-types` → `403` on `/api/admin/leave-types/**` (`POST`/`PATCH`/`DELETE`), while `GET /api/leave-types` remains accessible to leave applicants.
  - Missing `attendance:view-all` → `403` on `/api/admin/attendance` and `/api/admin/attendance/employee/[userId]/monthly`.

#### `TS-RBAC-HRM-002`: Category-Scoped Audit Ledger Gate (`GET /api/admin/audit-logs` & `[id]/audit-logs`)
- **When / Then:**
  - User with ONLY `attendance:audit-log` (lacking `leave:audit-log`):
    - `GET /api/admin/audit-logs?category=ATTENDANCE` or `BREAK` → `200 OK`.
    - `GET /api/admin/audit-logs?category=LEAVE` or `LEAVE_BALANCE` → `403 AUTH_FORBIDDEN`.
    - `GET /api/admin/audit-logs` (no category) → `200 OK` returning **strictly** `ATTENDANCE` & `BREAK` rows (never leaking `LEAVE` / `LEAVE_BALANCE` rows).
  - User with ONLY `leave:audit-log` (lacking `attendance:audit-log`):
    - `GET /api/admin/audit-logs?category=LEAVE` → `200 OK`; `category=ATTENDANCE` or `BREAK` or `GET /api/admin/attendance/[id]/audit-logs` → `403 AUTH_FORBIDDEN`; unfiltered `GET /api/admin/audit-logs` returns **strictly** `LEAVE` & `LEAVE_BALANCE` rows.
  - User with neither audit permission → `403 AUTH_FORBIDDEN` on `GET /api/admin/audit-logs` and `/api/admin/attendance/[id]/audit-logs`.

#### `TS-RBAC-HRM-003`: Scoped Admin Dashboard Payload (`GET /api/admin/dashboard`)
- **Given:** User has `leave:approve` ONLY (lacks `attendance:view-all` and `attendance:edit`), or `attendance:view-all` ONLY.
- **When:** `GET /api/admin/dashboard` is called.
- **Then:** User with no admin permissions receives `403 AUTH_FORBIDDEN`; user with partial permissions receives only the slices they are permitted to see (`pendingLeavesPreview` / `pendingLeaveCount` only if `leave:approve`; `pendingRegularizationsPreview` / `pendingRegularizationCount` only if `attendance:edit`; roster KPIs/donut/breaks only if `attendance:view-all`).

#### `TS-RBAC-HRM-004`: Non-`ADMIN` Self-Action Safeguard
- **Given:** A non-`ADMIN` user (e.g., `HR`) holds `attendance:edit`, `leave:approve`, and `leave:manage-balances`.
- **When:** That user attempts to approve/reject their own regularization/break-regularization request, approve/reject their own leave request, direct-regularize their own attendance (`userId === actor.id`), or adjust their own leave balance (`userId === actor.id`).
- **Then:** Backend rejects every self-action with `403 SELF_ACTION_FORBIDDEN` (`ADMIN` retains bypass as needed).

#### `TS-RBAC-HRM-005`: Frontend SSR & Client Hiding (Zero Unauthorized Links, Tabs, or Action Buttons)
- **When / Then:**
  - `Navbar` displays only links & pending badges matching `grantedPermissions` (e.g., user with `leave:approve` + `leave:audit-log` sees `Leave Approvals` link + badge, NOT `Attendance`, `Shifts`, or `Regularizations`).
  - Navigating directly to `/admin/regularizations` without (`attendance:edit` or `attendance:audit-log`) or `/admin/leaves` without any leave-admin permission redirects via SSR to `/dashboard`.
  - User with `attendance:edit` ONLY (no `attendance:audit-log`) visiting `/admin/regularizations` sees ONLY `Regularization Requests` (no `Audit History` tab), and in `LiveRosterTable` sees `[Regularize]` without `[Audit]`.
  - User with `attendance:view-all` ONLY (no `attendance:edit`, no `attendance:audit-log`) visiting `/admin/attendance` & `EmployeeCalendarModal` -> `DayDetailModal` sees calendar/timeline read-only without `[Regularize]`, `[Audit]`, or `Regularize Attendance & Breaks`.
  - `/admin/leaves` hides `Leave Requests`, `Leave Types`, `Employee Balances`, and `Audit History` tabs dynamically based on permissions and defaults to the first permitted tab.

#### `TS-RBAC-HRM-006`: Live Permission Revocation & IP Gate Precedence
- **Given:** A user holds `leave:approve` in `role_permissions` and signs in, then Admin revokes `leave:approve` in CRM `role_permissions`.
- **When:** The user makes an immediate API call (`POST /api/admin/leaves/[id]/approve`) without signing out/in.
- **Then:** Backend immediately enforces the live DB check and returns `403 AUTH_FORBIDDEN`. If the user connects from an unauthorized IP (without `settings:ip-restrictions`), IP enforcement still rejects first with `403 IP_RESTRICTED` even when they hold HRM admin permissions.

---

### 2.17 Total-Time UI Alignment & One-Time Backfill Migration (`TS-TOT-UI`, `TS-MIG-BACKFILL`)

#### `TS-TOT-UI-001`: Consistent Total Shift Time Across All Admin & Employee UI Views
- **Given:** Attendance records exist with breaks (`grossMinutes = 540` / `9h 0m`, `totalBreakMinutes = 45`, `netWorkMinutes = 495` / `8h 15m`), active `ON_BREAK` shifts, `ANOMALY_STALE` rows (`grossMinutes = 900`), and monthly summary totals (`totalGrossMinutes = 540`, `totalNetMinutes = 500`).
- **When / Then:**
  - `LiveRosterTable` (`/admin/attendance`): Column header remains strictly **`Work Time`**, and displays `9h 0m 0s` (total shift time) rather than `8h 15m 0s`.
  - `AdminDashboard` (`/dashboard`): `Present Today` → **`Shift Time`** uses total elapsed span (falling back to `grossMinutes` for `ANOMALY_STALE`) without subtracting completed or active breaks.
  - `AttendanceCalendar`: Monthly KPI shows **`Total Work Hours`** = `9.0h` (`totalGrossMinutes`), and worked day cells display `(day.grossMinutes / 60).toFixed(1)h`.
  - `PunchCard` & `DayDetailModal`: Summary bars/cards display total shift duration (`9h 0m 0s`) without break subtraction alongside `Total Breaks`.

#### `TS-MIG-BACKFILL-001`: One-Time Prisma SQL Backfill Migration & Isolation Guard
- **Given:** `hrm_attendance_records` contains legacy rows:
  1. Completed non-regularized row with `grossMinutes = 470`, `netWorkMinutes = 430`, `status = 'HD'`
  2. Completed **regularized** (`isRegularized = true`) row with `grossMinutes = 320`, `netWorkMinutes = 280`, `status = 'A'`
  3. Completed row already matching (`grossMinutes = 500`, `status = 'P'`) and short row (`grossMinutes = 240`, `status = 'A'`)
  4. Protected non-completed/synthetic rows: `IN_PROGRESS` (`lastPunchOut = null`, `grossMinutes = 0`), `ANOMALY_STALE` (`lastPunchOut = null`), `LV`, and `WO`
- **When:** Prisma migration `migration.sql` runs and `verifyAllHrmMigrations()` executes.
- **Then:**
  - Row (1) upgrades `HD` → `P`; Row (2) (`isRegularized = true`, NOT skipped) upgrades `A` → `HD`; Row (3) stays unchanged; all Row (4) records (`IN_PROGRESS`, `ANOMALY_STALE`, `LV`, `WO`) remain untouched.
  - `npm run db:verify-migrations` passes strictly `hrm_*`-scoped DML rules with 0 violations.



