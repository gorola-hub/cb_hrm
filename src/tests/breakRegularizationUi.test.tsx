import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DayDetailModal } from '@/components/attendance/DayDetailModal';
import { EmployeeCalendarModal } from '@/components/admin/EmployeeCalendarModal';
import { AttendanceEditModal, RosterEntryItem } from '@/components/admin/AttendanceEditModal';
import AdminRegularizationsPage from '@/app/(admin)/admin/regularizations/page';
import { MonthDayAttendance } from '@/service/attendance.service';

describe('Phase 12 Step 12.4: Admin Calendar Regularize, Break Regularization UI & 3-Tab Regularizations Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('TS-ADM-CAL-REG-001: EmployeeCalendarModal allows ADMIN to click a day and click Regularize Attendance -> AttendanceEditModal', async () => {
    const monthlyPayload = {
      success: true,
      data: {
        yearMonth: '2026-12',
        summary: {
          totalDays: 1,
          presentCount: 0,
          halfDayCount: 0,
          absentCount: 1,
          leaveCount: 0,
          weekOffCount: 0,
          lateCount: 0,
          totalNetMinutes: 0,
          totalGrossMinutes: 0,
        },
        days: [
          {
            id: 'att_1',
            date: '2026-12-01',
            dayNumber: 1,
            dayOfWeek: 'Tuesday',
            isWeekend: false,
            status: 'ANOMALY_STALE',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            firstPunchIn: '2026-12-01T19:00:00+05:30',
            lastPunchOut: null,
            isRegularized: false,
            breaks: [],
          },
        ],
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(monthlyPayload),
    });

    render(
      <EmployeeCalendarModal
        employee={{ userId: 'u_denver', alias: 'Denver', name: 'Denver Jones', roleCode: 'BROKER' }}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('day-times-2026-12-01')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('day-times-2026-12-01'));
    await waitFor(() => {
      expect(screen.getByText('Attendance Details')).toBeInTheDocument();
    });

    // Employee buttons hidden; Admin Regularize Attendance & Breaks shown
    expect(screen.queryByRole('button', { name: /request regularization/i })).toBeNull();
    const adminRegBtn = screen.getByRole('button', { name: /regularize attendance & breaks/i });
    fireEvent.click(adminRegBtn);

    await waitFor(() => {
      expect(screen.getByText(/Regularize Attendance & Breaks — Denver Jones/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /save regularization/i })).toBeInTheDocument();
    });
  });

  it('DayDetailModal increases left summary card heights for balanced layout beside action buttons', () => {
    const day = {
      id: 'att_card_1',
      date: '2026-12-01',
      dayNumber: 1,
      dayOfWeek: 'Tuesday',
      isWeekend: false,
      status: 'ANOMALY_STALE',
      isLate: false,
      lateMinutes: 0,
      grossMinutes: 0,
      totalBreakMinutes: 0,
      netWorkMinutes: 0,
      firstPunchIn: '2026-12-01T22:32:00+05:30',
      lastPunchOut: null,
      isRegularized: false,
      breaks: [],
    } as unknown as MonthDayAttendance;

    render(
      <DayDetailModal
        day={day}
        adminTargetEmployee={{ userId: 'u_denver', alias: 'Denver', name: 'Denver Jones' }}
        onClose={vi.fn()}
      />
    );

    const shiftCard = screen.getByText('Shift Schedule').closest('div.bg-secondary');
    const grossCard = screen.getByText('Gross Duration').closest('div.bg-secondary');
    expect(shiftCard?.className).toContain('min-h-[88px]');
    expect(grossCard?.className).toContain('min-h-[88px]');

    // Card and break trail must expand naturally in a single-column layout with bottom actions (no right-side split, no internal scroll)
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-w-2xl');
    expect(dialog.className).not.toContain('max-w-5xl');
    expect(dialog.className).not.toContain('max-h-');
    expect(dialog.className).not.toContain('overflow-y-auto');
    expect(dialog.innerHTML).not.toContain('lg:grid-cols-12');
    expect(dialog.innerHTML).not.toContain('lg:col-span-5');
  });

  it('DayDetailModal (non-admin employee panel) grows with break list without internal card scroll', () => {
    const dayWithBreaks = {
      id: 'att_emp_1',
      date: '2026-12-01',
      dayNumber: 1,
      dayOfWeek: 'Tuesday',
      isWeekend: false,
      status: 'P',
      isLate: false,
      lateMinutes: 0,
      grossMinutes: 540,
      totalBreakMinutes: 30,
      netWorkMinutes: 510,
      firstPunchIn: '2026-12-01T19:00:00+05:30',
      lastPunchOut: '2026-12-02T04:00:00+05:30',
      isRegularized: false,
      breaks: [
        {
          id: 'b1',
          attendanceRecordId: 'att_emp_1',
          breakStart: '2026-12-01T21:00:00+05:30',
          breakEnd: '2026-12-01T21:15:00+05:30',
          durationMinutes: 15,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'b2',
          attendanceRecordId: 'att_emp_1',
          breakStart: '2026-12-01T23:00:00+05:30',
          breakEnd: '2026-12-01T23:15:00+05:30',
          durationMinutes: 15,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    } as unknown as MonthDayAttendance;

    render(<DayDetailModal day={dayWithBreaks} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-w-2xl');
    expect(dialog.className).not.toContain('max-w-5xl');
    expect(dialog.className).not.toContain('max-h-');
    expect(dialog.className).not.toContain('overflow-y-auto');
    expect(dialog.innerHTML).not.toContain('lg:grid-cols-12');
    expect(dialog.innerHTML).not.toContain('lg:col-span-5');

    const breakList = screen.getByText('Break #1').closest('div.space-y-2');
    expect(breakList?.className).not.toContain('max-h-');
    expect(breakList?.className).not.toContain('overflow-y-auto');
  });

  it('TS-BRK-REG-002: DayDetailModal enables Request Break Regularization on IN_PROGRESS shifts and hides punch regularization', async () => {
    const activeDay = {
      id: 'att_live_1',
      date: '2026-12-07',
      dayNumber: 7,
      dayOfWeek: 'Monday',
      isWeekend: false,
      status: 'IN_PROGRESS',
      isLate: false,
      lateMinutes: 0,
      grossMinutes: 0,
      totalBreakMinutes: 10,
      netWorkMinutes: 0,
      firstPunchIn: new Date('2026-12-07T18:30:00+05:30'),
      lastPunchOut: null,
      isRegularized: false,
      breaks: [
        {
          id: 'brk_1',
          attendanceRecordId: 'att_live_1',
          breakStart: new Date('2026-12-07T20:00:00+05:30'),
          breakEnd: new Date('2026-12-07T20:10:00+05:30'),
          durationMinutes: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    } as MonthDayAttendance;

    const onSubmitted = vi.fn();
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true, request: { id: 'breq_1', status: 'PENDING' } }),
    });

    render(
      <DayDetailModal
        day={activeDay}
        onClose={vi.fn()}
        onRegularizationSubmitted={onSubmitted}
      />
    );

    // Attendance punch request NOT allowed on IN_PROGRESS shift
    expect(screen.queryByRole('button', { name: /request attendance regularization/i })).toBeNull();

    // Break regularization IS available
    const brkBtn = screen.getByRole('button', { name: /request break regularization/i });
    fireEvent.click(brkBtn);

    fireEvent.change(screen.getByLabelText(/break start \(ist\)/i), {
      target: { value: '2026-12-07T21:00' },
    });
    fireEvent.change(screen.getByLabelText(/break end \(ist\)/i), {
      target: { value: '2026-12-07T21:15' },
    });
    fireEvent.change(screen.getByLabelText(/break reason/i), {
      target: { value: 'Missed punching offline break' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit break request/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/break-regularizations',
        expect.objectContaining({ method: 'POST' })
      );
      expect(onSubmitted).toHaveBeenCalled();
    });
  });

  it('TS-BRK-REG-004 (Modal): AttendanceEditModal supports editing/adding breaks and sends breaks array', async () => {
    const entry: RosterEntryItem = {
      user: {
        id: 'u1',
        name: 'Denver Jones',
        email: 'denver@capitalbridgelogistics.com',
        empId: 'EMP01',
        alias: 'Denver',
        role: { id: 'r1', code: 'BROKER', name: 'Broker' },
        designation: null,
      },
      assignedShift: null,
      attendance: {
        id: 'att_1',
        workDate: '2026-12-06',
        firstPunchIn: '2026-12-06T19:00:00+05:30',
        lastPunchOut: '2026-12-07T04:00:00+05:30',
        grossMinutes: 540,
        totalBreakMinutes: 0,
        netWorkMinutes: 540,
        isLate: false,
        lateMinutes: 0,
        status: 'P',
        isRegularized: false,
      },
      breaks: [],
      activeBreak: null,
      auditLogCount: 0,
      liveState: 'COMPLETED',
    };

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true, record: entry.attendance }),
    });
    global.fetch = fetchMock;

    render(
      <AttendanceEditModal
        entry={entry}
        workDate="2026-12-06"
        onClose={vi.fn()}
        onRegularized={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /\+ add break/i }));
    fireEvent.change(screen.getByLabelText(/break #1 start/i), {
      target: { value: '2026-12-06T22:00' },
    });
    fireEvent.change(screen.getByLabelText(/break #1 end/i), {
      target: { value: '2026-12-06T22:20' },
    });
    fireEvent.change(screen.getByLabelText(/regularization reason/i), {
      target: { value: 'Adding forgotten tea break' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save regularization/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/attendance/regularize',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"breaks"'),
        })
      );
    });
  });

  it('renders 2-tab /admin/regularizations page (Requests with Attendance & Break columns + Read-Only Audit History)', async () => {
    global.fetch = vi.fn((url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('/api/admin/audit-logs')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              logs: [
                {
                  id: 'aud_1',
                  category: 'BREAK',
                  source: 'REQUEST_APPROVAL',
                  changedByRole: 'ADMIN',
                  fieldChanged: 'Break Added',
                  oldValue: 'None',
                  newValue: '20:00 -> 20:20 (20m)',
                  reason: 'Approved missed tea break',
                  createdAt: '2026-12-08T02:00:00.000Z',
                  admin: { id: 'a1', name: 'System Admin', alias: null, email: 'admin@cb.com', role: { code: 'ADMIN', name: 'Admin' } },
                  employee: { id: 'u1', name: 'Denver Jones', alias: 'Denver', empId: 'EMP01' },
                  attendanceRecord: { id: 'att_1', workDate: '2026-12-07', status: 'IN_PROGRESS' },
                },
              ],
            }),
        } as Response);
      }
      if (urlStr.includes('/api/admin/break-regularizations')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: {
                pendingCount: 1,
                requests: [
                  {
                    id: 'breq_1',
                    workDate: '2026-12-07',
                    action: 'ADD',
                    requestedBreakStart: '2026-12-07T20:00:00+05:30',
                    requestedBreakEnd: '2026-12-07T20:20:00+05:30',
                    reason: 'Missed logging offline break',
                    status: 'PENDING',
                    createdAt: '2026-12-07T21:00:00.000Z',
                    user: { id: 'u1', name: 'Denver Jones', email: 'd@cb.com', empId: 'EMP01', alias: 'Denver', role: { code: 'BROKER', name: 'Broker' } },
                    attendanceRecord: { id: 'att_1', workDate: '2026-12-07', status: 'IN_PROGRESS' },
                    breakRecord: null,
                  },
                ],
              },
            }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: {
              pendingCount: 1,
              requests: [
                {
                  id: 'reg_1',
                  workDate: '2026-12-06',
                  requestedPunchIn: '2026-12-06T19:00:00+05:30',
                  requestedPunchOut: '2026-12-07T04:00:00+05:30',
                  reason: 'Forgot to punch out',
                  status: 'PENDING',
                  createdAt: '2026-12-07T08:00:00.000Z',
                  user: { id: 'u2', name: 'Aakansha Tyagi', email: 'a@cb.com', empId: 'EMP02', alias: 'Aakansha J', role: { code: 'BROKER', name: 'Broker' } },
                  attendanceRecord: { id: 'att_2', status: 'ANOMALY_STALE', firstPunchIn: '2026-12-06T19:00:00+05:30', lastPunchOut: null },
                },
              ],
            },
          }),
      } as Response);
    });

    render(<AdminRegularizationsPage />);

    // Strictly 2 top-level page tabs
    const pageTabs = screen
      .getAllByRole('tab')
      .filter((t) => /regularization requests|audit history/i.test(t.textContent || ''));
    expect(pageTabs).toHaveLength(2);

    const requestsTab = screen.getByRole('tab', { name: /regularization requests/i });
    const auditTab = screen.getByRole('tab', { name: /audit history/i });
    expect(requestsTab).toBeInTheDocument();
    expect(auditTab).toBeInTheDocument();

    // Combined Requests tab displays BOTH Attendance and Break sections side-by-side simultaneously
    await waitFor(() => {
      expect(screen.getByText('Attendance Regularizations')).toBeInTheDocument();
      expect(screen.getByText('Break Regularizations')).toBeInTheDocument();
      expect(screen.getByText('Forgot to punch out')).toBeInTheDocument();
      expect(screen.getByText('Missed logging offline break')).toBeInTheDocument();
    });

    // Switch to Audit History tab (strictly read-only)
    fireEvent.click(auditTab);
    await waitFor(() => {
      expect(screen.getByText('Break Added')).toBeInTheDocument();
      expect(screen.getByText('20:00 -> 20:20 (20m)')).toBeInTheDocument();
      expect(screen.getByText('System Admin')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /delete|edit audit/i })).toBeNull();
  });

  it('AttendanceEditModal preserves original sub-minute timestamps on untouched fields and breaks', async () => {
    const originalPunchIn = '2026-12-06T18:04:42.310Z'; // 23:34:42.310 IST
    const originalBrk1Start = '2026-12-06T18:05:15.100Z';
    const originalBrk1End = '2026-12-06T18:06:40.200Z';
    const originalBrk2Start = '2026-12-06T18:41:22.500Z';
    const originalBrk2End = '2026-12-06T21:31:49.800Z';

    const entry: RosterEntryItem = {
      user: {
        id: 'u1',
        name: 'Denver Jones',
        email: 'denver@capitalbridgelogistics.com',
        empId: 'EMP01',
        alias: 'Denver',
        role: { id: 'r1', code: 'BROKER', name: 'Broker' },
        designation: null,
      },
      assignedShift: null,
      attendance: {
        id: 'att_1',
        workDate: '2026-12-06',
        firstPunchIn: originalPunchIn,
        lastPunchOut: null,
        grossMinutes: 0,
        totalBreakMinutes: 171,
        netWorkMinutes: 0,
        isLate: false,
        lateMinutes: 0,
        status: 'IN_PROGRESS',
        isRegularized: false,
      },
      breaks: [
        {
          id: 'brk_1',
          breakStart: originalBrk1Start,
          breakEnd: originalBrk1End,
          durationMinutes: 1,
        },
        {
          id: 'brk_2',
          breakStart: originalBrk2Start,
          breakEnd: originalBrk2End,
          durationMinutes: 170,
        },
      ],
      activeBreak: null,
      auditLogCount: 0,
      liveState: 'WORKING',
    };

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true, record: entry.attendance }),
    });
    global.fetch = fetchMock;

    render(
      <AttendanceEditModal
        entry={entry}
        workDate="2026-12-06"
        onClose={vi.fn()}
        onRegularized={vi.fn()}
      />
    );

    // Edit ONLY Break #1 end time; leave First Punch-In and Break #2 untouched
    fireEvent.change(screen.getByLabelText(/break #1 end/i), {
      target: { value: '2026-12-06T23:40' },
    });
    fireEvent.change(screen.getByLabelText(/regularization reason/i), {
      target: { value: 'Extending break 1 only' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save regularization/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const sentBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sentBody.firstPunchIn).toBe(originalPunchIn);
    expect(sentBody.breaks[0].breakStart).toBe(originalBrk1Start);
    expect(sentBody.breaks[1].breakStart).toBe(originalBrk2Start);
    expect(sentBody.breaks[1].breakEnd).toBe(originalBrk2End);
  });

  it('AttendanceEditModal renders without internal card or break-list scrollbars', () => {
    const entry: RosterEntryItem = {
      user: {
        id: 'u1',
        name: 'Denver Jones',
        email: 'denver@capitalbridgelogistics.com',
        empId: 'EMP01',
        alias: 'Denver',
        role: { id: 'r1', code: 'BROKER', name: 'Broker' },
        designation: null,
      },
      assignedShift: null,
      attendance: {
        id: 'att_1',
        workDate: '2026-12-06',
        firstPunchIn: '2026-12-06T19:00:00+05:30',
        lastPunchOut: null,
        grossMinutes: 0,
        totalBreakMinutes: 10,
        netWorkMinutes: 0,
        isLate: false,
        lateMinutes: 0,
        status: 'IN_PROGRESS',
        isRegularized: false,
      },
      breaks: [
        {
          id: 'brk_1',
          breakStart: '2026-12-06T20:00:00+05:30',
          breakEnd: '2026-12-06T20:10:00+05:30',
          durationMinutes: 10,
        },
      ],
      activeBreak: null,
      auditLogCount: 0,
      liveState: 'WORKING',
    };

    render(
      <AttendanceEditModal
        entry={entry}
        workDate="2026-12-06"
        onClose={vi.fn()}
        onRegularized={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-w-2xl');
    expect(dialog.className).not.toContain('max-w-5xl');
    expect(dialog.className).not.toContain('max-h-');
    expect(dialog.className).not.toContain('overflow-y-auto');
    expect(dialog.innerHTML).not.toContain('lg:grid-cols-12');
    expect(dialog.innerHTML).not.toContain('lg:col-span-5');

    const breakRowsContainer = screen.getByLabelText(/break #1 start/i).closest('div.space-y-2');
    expect(breakRowsContainer?.className).not.toContain('max-h-');
    expect(breakRowsContainer?.className).not.toContain('overflow-y-auto');
  });

  it('AdminAuditLogTable displays Shift workDate when attendanceRecord is null (rejected attendance request)', async () => {
    global.fetch = vi.fn((url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('/api/admin/audit-logs')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              logs: [
                {
                  id: 'aud_rej_1',
                  category: 'ATTENDANCE',
                  source: 'REQUEST_REJECTION',
                  changedByRole: 'ADMIN',
                  workDate: '2026-12-04',
                  fieldChanged: 'Regularization Request',
                  oldValue: 'PENDING (19:00 -> 04:00)',
                  newValue: 'REJECTED',
                  reason: 'No biometric activity found',
                  createdAt: '2026-12-08T03:30:00.000Z',
                  admin: { id: 'a1', name: 'Admin', alias: 'Admin', email: 'admin@cb.com', role: { code: 'ADMIN', name: 'Admin' } },
                  employee: { id: 'u1', name: 'Denver Jones', alias: 'Denver', empId: 'EMP01' },
                  attendanceRecord: null,
                },
              ],
            }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, data: { pendingCount: 0, requests: [] } }),
      } as Response);
    });

    render(<AdminRegularizationsPage />);
    fireEvent.click(screen.getByRole('tab', { name: /audit history/i }));

    await waitFor(() => {
      expect(screen.getByText('Shift: 2026-12-04')).toBeInTheDocument();
      expect(screen.getByText('REJECTED')).toBeInTheDocument();
      expect(screen.getByText('No biometric activity found')).toBeInTheDocument();
    });
  });

  it('AdminRegularizationTable safely renders structured { code, message } error payloads without crashing React', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: () =>
        Promise.resolve({
          success: false,
          error: { code: 'IP_RESTRICTED', message: 'Access denied: Your IP address is not authorized.' },
        }),
    });

    render(<AdminRegularizationsPage />);

    await waitFor(() => {
      expect(
        screen.getAllByText('Access denied: Your IP address is not authorized.').length
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it('AttendanceEditModal omits totalBreakMinutesOverride when only Last Punch-Out is edited and breaks are untouched (prevents 99m->98m rounding drift)', async () => {
    const entry: RosterEntryItem = {
      user: {
        id: 'u1',
        name: 'Denver Jones',
        email: 'denver@capitalbridgelogistics.com',
        empId: 'EMP01',
        alias: 'Denver',
        role: { id: 'r1', code: 'BROKER', name: 'Broker' },
        designation: null,
      },
      assignedShift: null,
      attendance: {
        id: 'att_1',
        workDate: '2026-11-26',
        firstPunchIn: '2026-11-26T18:30:00+05:30',
        lastPunchOut: null,
        grossMinutes: 0,
        totalBreakMinutes: 99,
        netWorkMinutes: 0,
        isLate: false,
        lateMinutes: 0,
        status: 'ANOMALY_STALE',
        isRegularized: false,
      },
      breaks: [
        {
          id: 'brk_1',
          breakStart: '2026-11-26T20:00:10+05:30',
          breakEnd: '2026-11-26T21:38:50+05:30', // 98m40s -> DB stored 99m, minute-truncated is 98m!
          durationMinutes: 99,
        },
      ],
      activeBreak: null,
      auditLogCount: 0,
      liveState: 'ANOMALY_STALE',
    };

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true, record: entry.attendance }),
    });
    global.fetch = fetchMock;

    render(
      <AttendanceEditModal
        entry={entry}
        workDate="2026-11-26"
        onClose={vi.fn()}
        onRegularized={vi.fn()}
      />
    );

    // Input should show the true DB total (99), not 98
    expect((screen.getByLabelText(/total break minutes/i) as HTMLInputElement).value).toBe('99');

    // Only edit Last Punch-Out; leave breaks completely untouched
    fireEvent.change(screen.getByLabelText(/last punch-out/i), {
      target: { value: '2026-11-27T04:09' },
    });
    fireEvent.change(screen.getByLabelText(/regularization reason/i), {
      target: { value: 'Testing punch-out only' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save regularization/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const sentBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(sentBody.breaks).toBeUndefined();
    expect(sentBody.totalBreakMinutesOverride).toBeUndefined();
  });
});
