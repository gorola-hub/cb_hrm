# Capital Bridge HRM — Complete Operational Guide & End-to-End Walkthrough

> **Audience:** Management, Operations Leadership, and Human Resources  
> **Status:** Official Non-Technical Operational Standard  
> **Companion Document:** TECHNICAL_ARCHITECTURE.md  
> **Date:** October 2026

---

## Executive Summary: The Unified System Vision

Capital Bridge operations rely on a modern, two-pillar digital ecosystem designed to maximize brokerage efficiency while offering seamless employee self-service:

- Capital Bridge HRM: Employee Self-Service Portal (Attendance, Breaks in IST, Leaves)
- Capital Bridge CRM: Freight Brokerage Core (Shipments, Customers, Carriers, Invoicing)
- One Shared Secure Database: Zero duplicate employee onboarding.


+-------------------------------------------------------------------------------+
|                           CAPITAL BRIDGE ECOSYSTEM                            |
+---------------------------------------+---------------------------------------+
|          CAPITAL BRIDGE HRM           |          CAPITAL BRIDGE CRM           |
|    (Employee Self-Service Portal)     |       (Freight Brokerage Core)        |
+---------------------------------------+---------------------------------------+
|  [1] Employee Logs In                 |  [1] Manages Freight, Loads & Trucks  |
|  [2] Live Clock in IST (Indian Time)  |  [2] Customers, Carriers & Invoicing  |
|  [3] Punch In (Date Locked to Today)  |  [3] Sole Master for User Management: |
|  [4] Flexible "Break" & "Back"        |      - Add new employees here         |
|  [5] Submit Leave Requests            |      - Assign roles / permissions     |
|                                       |      - Deactivate former staff        |
|  >>> [ BUTTON: Open CRM ] >>>>>>>>>>>>|  >>> Instant Access (No Password) >>> |
+---------------------------------------+---------------------------------------+
                    |                                       |
                    +-------------------+-------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                       ONE CENTRAL SECURE DATABASE                             |
|              (Both apps connect to the exact same database)                   |
|                                                                               |
|  * Users & Roles: Maintained solely by CRM (Shared with HRM in real-time)     |
|  * Attendance & Leaves: Recorded and updated by HRM in real-time              |
+-------------------------------------------------------------------------------+


### The Golden Rule: Centralized User Management
All employee onboarding, role assignment, and access deactivation happens in ONE place: the CRM.
- You never have to create an employee twice.
- As soon as an employee is added or granted access in the CRM, they can immediately log in to the HRM portal.
- If an employee leaves the company or is marked inactive in the CRM, their access to both the CRM and the HRM is revoked instantly.

---

## 1. The Employee (Agent) Journey — Step-by-Step

[18:30 IST - Arrive Early]
           |
           v
+-----------------------+
|   Log In to HRM       |  ---> Uses standard CRM email & password
+-----------------------+
           |
           v
+-----------------------+
| Click [ PUNCH IN ]    |  ---> Work date locked to today (e.g., Oct 31)
+-----------------------+       Grace period up to 120 mins before shift
           |
           +-----------------------+
           |                       |
           v                       v
+-----------------------+   +-------------------------------+
|  Active Work Shift    |   | Click [ Open CRM ]            |
|  (Work timer running) |   | Jump straight into CRM loads  |
+-----------------------+   | (Zero login prompts!)         |
     |             ^        +-------------------------------+
     |             |
[TAKE BREAK]  [BACK FROM BREAK]
     |             |
     v             |
+-----------------------+
|      On Break         |  ---> Work timer pauses, break timer starts.
|  (No limit on breaks) |       Take as many breaks as needed.
+-----------------------+
           |
    [03:30 AM Morning]
           |
           v
+-----------------------+
| Click [ PUNCH OUT ]   |  ---> Shift ends for Oct 31 (Nov 1 stays clean)
+-----------------------+
           |
           v
+---------------------------------------------------------------+
|                  Automatic Hours Calculation                  |
|          Total Work Time = Punch Out - Punch In               |
+---------------------------------------------------------------+
           |
           +-------------> Total >= 7.5 hrs  --->  [ P ] Present (Full Day)
           |
           +-------------> Total 5 to 7.5 hrs -->  [ HD ] Half Day
           |
           +-------------> Total < 5.0 hrs  ---->  [ A ] Absent


### Step 1: Logging In to the Portal
- The employee opens `hrm.capitalbridgelogistics.com`.
- They log in using their standard company email and password.
- No separate accounts or credentials are needed.

### Step 2: The Self-Service Attendance Dashboard
- Live Indian Clock: Real-time digital clock displays Indian Standard Time (IST), ensuring accuracy regardless of local computer clocks.
- Assigned Shift: Displays their shift (e.g. 19:00 - 03:30 IST).
- Live Status: Shows OFFLINE until punch-in.
- Large interactive [PUNCH IN] button.

### Step 3: Punching In (Shift Starts)
- Employee clicks [PUNCH IN].
- Early arrival is fully permitted (up to 2 hours early) with zero penalty.
- Today's date is locked as the "Work Date".
- Live work timer starts running.
- Button transforms into [TAKE BREAK] and [PUNCH OUT].

### Step 4: The One-Click Bridge to the CRM
- In the top navigation bar, the employee clicks [Open CRM].
- A new tab opens directly into the CRM.
- The system automatically authenticates them — NO password required.
- The employee is on their CRM dashboard in under a second.

### Step 5: Taking Breaks During the Night Shift
- To take a break, employee clicks [TAKE BREAK].
  - Work timer pauses. Break timer begins. Button changes to [BACK FROM BREAK].
- Upon returning, employee clicks [BACK FROM BREAK].
  - Work timer resumes; break duration is recorded.
- There are NO rigid limits (e.g., 15-15-30). Breaks can be taken as needed.

### Step 6: Requesting a Leave
- Employee navigates to "My Leaves" (`/leaves`).
- Company leave uses **Paid Leave (`PAID`)**, accruing **+1 day on the 1st of each eligible month** after a **3-month waiting period** based on CRM joining date (`<= 15th` starts `joiningMonth + 3`; `> 15th` starts `joiningMonth + 4`; if no joining date is set, `/leaves` displays `0` and prompts the employee to contact an Administrator).
- Employee selects Paid Leave, dates (evaluating accrued balance up to the leave's end-date month), and enters a reason.
- Submits request -> status shows "Pending Approval".
- Admin is immediately notified on their portal.

### Step 7: Ending the Night Shift (Morning Punch-Out)
- At 03:40 AM the next morning, employee clicks [PUNCH OUT].
- System computes Total Shift Time (`Punch Out - Punch In`), Total Break Time, and Net Time (`Gross - Breaks`).
- If Total Time >= 7.5 hours -> Marked P (Present) (`5.0–7.5h` -> `HD`, `< 5.0h` -> `A`).
- Shift is recorded under the start date (e.g. Oct 31), leaving the next day (Nov 1) clean and ready.

### Step 8: Personal Attendance Calendar, Timeline & Regularization Requests
- Monthly Calendar Grid: Color-coded by status (P=Green, HD=Orange, A=Red, LV=Blue, WO=Grey, L=Late tag).
- Each day cell displays the punch-in and punch-out IST times (`18:55 - 03:35`), `<firstPunchIn> - --:--` for `STALE`, and `--:--` for `A`.
- Clicking any date opens a Day Detail Card showing:
  - Exact punch-in & punch-out times and total shift hours worked (`Gross` + breaks)
  - Visual Shift Timeline Bar (working intervals in green/blue, breaks in red, hover tooltips for duration)
  - Itemized Break Audit Trail (every individual break with start/end times and durations)
  - For past/current `STALE`, `A`, `HD`, or `P` days, employees (`BROKER`, `ACCOUNTANT`) can click **[Request Regularization]** to propose punch-in/out times with a mandatory reason.

---

## 2. The Admin & Operations Manager Journey
+-----------------------------------------------+
|             Admin Logs In to HRM              |
+-----------------------------------------------+
                       |
                       +---------------------------------------+
                       |                                       |
                       v                                       v
+-----------------------------------------------+   +-----------------------------+
|            LIVE COMPANY ROSTER                |   |    NOTIFICATION BELL [3]    |
| - Filter by Date, Shift, Department           |   +-----------------------------+
| - See Real-Time Statuses (Working / On Break) |                  |
| - View Break Timelines: [ 45m (3) v ]         |                  v
+-----------------------------------------------+   +-----------------------------+
                       |                            |   Pending Leave Queue       |
              [Need a Correction?]                  |   - Review reason & dates   |
                       |                            +-----------------------------+
                       v                                           |
+-----------------------------------------------+                  v
|         Admin Attendance Edit                 |   +-----------------------------+
| - Adjust In/Out times or status               |   | Click [ Approve ]           |
| - Enter mandatory explanation                 |   +-----------------------------+
| - Automatically logged in Audit History       |                  |
+-----------------------------------------------+                  v
                                                    +-----------------------------+
                                                    |  AUTOMATIC TIMENOTE:        |
                                                    |  Dates are automatically    |
                                                    |  marked as [ LV ] (Leave)   |
                                                    |  on the Attendance Sheet!   |
                                                    +-----------------------------+


### Step 1: Admin Dashboard (`/dashboard` for `ADMIN` or permissioned roles)
- Administrators never punch in or store personal attendance; `/dashboard` presents an executive real-time view (defaulting to `BROKER`, with `ACCOUNTANT` selectable):
  - **6 KPI Cards:** **Working** (`IN_PROGRESS` and not on break), On Break, Late Today, On Leave, **Present Today** (all punched-in agents regardless of current/exit status, including `ANOMALY_STALE`), and **Absent**.
  - **Attendance Donut Chart:** Center displays total active employees; slices show Present (`WORKING` + `ON_BREAK` + `P` + `HD` + `ANOMALY_STALE`), On Leave (`LV`), and Absent (`OFFLINE` + `A`).
  - **Currently Working Card:** Aliases strictly of agents actively working right now (agents on break move to *Currently on Breaks*; punched-out agents leave the card).
  - **Currently on Breaks Card:** Aliases and live break duration counters.
  - **Present Today & Daily Break Summary (Side-by-Side Tables):** Left table lists every punched-in employee (**Agent**, **Status**, **Shift Time** + punch-in/out times); right table shows **Daily Break Summary** (**Agent**, **No. of Breaks**, **Total Duration**) strictly for employees who have taken at least one break today. Both `/dashboard` and `/admin/attendance` refresh silently every 3 seconds when the tab is active.
  - **Pending Request Previews:** Latest 2 Pending Leave Requests and latest 2 Pending Regularization Requests with **View All** links.

### Step 2: Live Attendance Timeline & Employee Calendars (`/admin/attendance`)
- Automatically stays on the active night-shift operational date after 12:00 AM IST until afternoon rollover.
- Displays a per-employee **Timeline Roster Table** (Alias, Status, proportional Work/Break Timeline Bar with hover durations, Work Time [total shift time], Total Breaks, Total Break Time).
- Clicking any employee opens their monthly Attendance Calendar modal — Admins can also click any day in that calendar and click **[Regularize Attendance & Breaks]** directly inside the detail modal (in addition to row **[Regularize]** and **[Audit]** controls).

### Step 3: Regularizations, Break Requests & Audit History (`/admin/regularizations`)
- Employees submit **Attendance Regularization** (missed punch-in/out on closed/stale/absent days) or **Break Regularization** (`ADD` / `EDIT` / `DELETE` break intervals, including mid-shift while `IN_PROGRESS`) directly from any calendar day modal.
- Notification badge in the header alerts permitted reviewers (`attendance:edit`) across up to two permission-gated tabs on `/admin/regularizations`:
  1. **Regularization Requests (`attendance:edit`):**
     - **Attendance Regularizations (Left Column):** Review/adjust punch times and click **[Approve]** or **[Reject]** (mandatory reason).
     - **Break Regularizations (Right Column):** Review/adjust break intervals (`breakStart` / `breakEnd`) and click **[Approve]** or **[Reject]** (mandatory reason).
  2. **Audit History (`attendance:audit-log`):** Permanent immutable table showing **who** made each regularization change or rejection (`actor` + `changedByRole`), **which field**, **original value**, **new value** (including `REJECTED`), and **reason**.

### Step 4: Notification Bell, Leave Management & Leave Audit History (`/admin/leaves`)
- Notification Bell in header alerts permitted reviewers (`leave:approve`) to new leave requests.
- Up to four permission-gated tabs appear on `/admin/leaves` depending on the user's CRM-assigned permissions:
  1. **Leave Requests (`leave:approve`):** Review reason and click **[Approve]** (marks weekday attendance as `LV` + logs to Audit History) or **[Reject]** (mandatory reason + logs to Audit History).
  2. **Leave Types (`leave:manage-types`):** Create, edit, or deactivate leave types.
  3. **Employee Balances (`leave:manage-balances`):** Adjust employee quotas (**mandatory** reason required, logged to Audit History) and run year-end Carry-Forward Rollover (logged to Audit History).
  4. **Audit History (`leave:audit-log`):** Read-only ledger of all Leave Request approvals/rejections (`LEAVE`) and Leave Balance adjustments/rollovers (`LEAVE_BALANCE`).

### Step 5: Shift Master (`/admin/shifts`)
- Manage shifts (17:00, 17:30, 18:00, 18:30, 19:00, 19:30, 9-hour standard windows).
- Assign `BROKER` and `ACCOUNTANT` employees to shifts (`ADMIN` and `OWNER` excluded).

---

## 3. Business Rules Cheat Sheet

- Full Day Present (P): Net work >= 7.5 hours
- Half Day (HD): Net work 5.0 to 7.5 hours
- Absent (A): Net work < 5.0 hours
- Week Off (WO): Saturday / Sunday
- Approved Leave (LV): Automatically assigned upon leave approval
- Late (L): Punch-in > 15 minutes after shift start
- Night Shift Date: Always locked to the first punch-in date
- Employee & IP Management: Exclusively configured in CRM (`allowed_ips` & `role_permissions`); enforced identically across both CRM and HRM
