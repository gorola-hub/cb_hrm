import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LiveRosterTable } from '@/components/admin/LiveRosterTable';
import { AttendanceEditModal } from '@/components/admin/AttendanceEditModal';
import { Navbar } from '@/components/layout/Navbar';

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

describe('Phase 8 Admin Attendance Command Center UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Navbar Admin Attendance Link', () => {
    const baseUser = {
      id: 'usr_1',
      name: 'Test User',
      email: 'user@capitalbridgelogistics.com',
      designation: { name: 'Lead' },
    };

    it('shows Attendance link (/admin/attendance) for ADMIN and hides it for BROKER', () => {
      const { rerender } = render(
        <Navbar
          user={{ ...baseUser, role: { code: 'BROKER', name: 'Broker' } }}
          initialPendingLeaveCount={0}
        />
      );
      expect(screen.queryByRole('link', { name: /^attendance$/i })).toBeNull();

      rerender(
        <Navbar
          user={{ ...baseUser, role: { code: 'ADMIN', name: 'Admin' } }}
          initialPendingLeaveCount={0}
        />
      );
      expect(screen.getByRole('link', { name: /^attendance$/i })).toHaveAttribute(
        'href',
        '/admin/attendance'
      );
    });
  });

  describe('LiveRosterTable', () => {
    const sampleRosterResponse = {
      success: true,
      data: {
        workDate: '2026-11-26',
        isWeekend: false,
        kpis: {
          totalEmployees: 2,
          onShiftCount: 1,
          onBreakCount: 1,
          lateCount: 1,
          onLeaveCount: 0,
          staleCount: 1,
          completedCount: 0,
          offlineCount: 0,
        },
        filtersMeta: {
          shifts: [
            {
              id: 'sh_1900',
              code: 'SHIFT_1900',
              displayName: '19:00 - 03:30 IST',
              startTime: '19:00',
            },
          ],
          roles: [{ code: 'BROKER', name: 'Broker' }],
          designations: [{ code: 'SR_BROKER', name: 'Senior Freight Broker' }],
        },
        roster: [
          {
            user: {
              id: 'usr_1',
              name: 'Denver Broker',
              email: 'broker@capitalbridgelogistics.com',
              empId: 'EMP001',
              alias: 'Denver',
              role: { id: 'r1', code: 'BROKER', name: 'Broker' },
              designation: { id: 'd1', code: 'SR_BROKER', name: 'Senior Freight Broker' },
            },
            assignedShift: {
              id: 'sh_1900',
              code: 'SHIFT_1900',
              displayName: '19:00 - 03:30 IST',
              startTime: '19:00',
            },
            attendance: {
              id: 'att_1',
              workDate: '2026-11-26',
              firstPunchIn: '2026-11-26T14:00:00.000Z',
              lastPunchOut: null,
              grossMinutes: 0,
              totalBreakMinutes: 15,
              netWorkMinutes: 0,
              isLate: true,
              lateMinutes: 30,
              status: 'IN_PROGRESS',
              isRegularized: false,
            },
            breaks: [
              {
                id: 'brk_1',
                breakStart: '2026-11-26T14:30:00.000Z',
                breakEnd: null,
                durationMinutes: 0,
              },
            ],
            activeBreak: {
              id: 'brk_1',
              breakStart: '2026-11-26T14:30:00.000Z',
              breakEnd: null,
              durationMinutes: 0,
            },
            auditLogCount: 0,
            liveState: 'ON_BREAK',
          },
          {
            user: {
              id: 'usr_2',
              name: 'Alex Stale',
              email: 'alex@capitalbridgelogistics.com',
              empId: 'EMP002',
              alias: 'Alex',
              role: { id: 'r1', code: 'BROKER', name: 'Broker' },
              designation: null,
            },
            assignedShift: null,
            attendance: {
              id: 'att_2',
              workDate: '2026-11-26',
              firstPunchIn: '2026-11-25T13:30:00.000Z',
              lastPunchOut: null,
              grossMinutes: 0,
              totalBreakMinutes: 0,
              netWorkMinutes: 0,
              isLate: false,
              lateMinutes: 0,
              status: 'ANOMALY_STALE',
              isRegularized: true,
            },
            breaks: [],
            activeBreak: null,
            auditLogCount: 1,
            liveState: 'ANOMALY_STALE',
          },
          {
            user: {
              id: 'usr_3',
              name: 'Sam Closed',
              email: 'sam@capitalbridgelogistics.com',
              empId: 'EMP003',
              alias: 'Sam',
              role: { id: 'r1', code: 'BROKER', name: 'Broker' },
              designation: null,
            },
            assignedShift: null,
            attendance: {
              id: 'att_3',
              workDate: '2026-11-26',
              firstPunchIn: '2026-11-26T13:00:00.000Z',
              lastPunchOut: '2026-11-26T22:00:00.000Z',
              grossMinutes: 540,
              totalBreakMinutes: 45,
              netWorkMinutes: 495,
              isLate: false,
              lateMinutes: 0,
              status: 'P',
              isRegularized: false,
            },
            breaks: [
              {
                id: 'brk_2',
                breakStart: '2026-11-26T16:00:00.000Z',
                breakEnd: '2026-11-26T16:45:00.000Z',
                durationMinutes: 45,
              },
            ],
            activeBreak: null,
            auditLogCount: 0,
            liveState: 'COMPLETED',
          },
        ],
      },
    };

    it('renders restructured Timeline Roster without KPI cards, omits date on initial mount, and opens EmployeeCalendarModal on employee click', async () => {
      const fetchMock = vi.fn((url: string | URL | Request) => {
        const u = String(url);
        if (u.includes('/api/admin/attendance/employee/')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                success: true,
                data: {
                  yearMonth: '2026-11',
                  days: [],
                  summary: {
                    totalDays: 30,
                    presentCount: 1,
                    halfDayCount: 0,
                    absentCount: 0,
                    leaveCount: 0,
                    weekOffCount: 8,
                    lateCount: 0,
                    totalNetMinutes: 480,
                    totalGrossMinutes: 510,
                  },
                },
              }),
          } as Response);
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(sampleRosterResponse),
        } as Response);
      });
      global.fetch = fetchMock;

      render(<LiveRosterTable />);

      await waitFor(() => {
        expect(screen.getByText('Denver')).toBeInTheDocument();
      });

      // Initial request omits ?date so server resolves operational workDate across midnight
      const firstUrl = String(fetchMock.mock.calls[0][0]);
      expect(firstUrl).not.toContain('date=');

      // KPI cards moved to Admin Dashboard
      expect(screen.queryByText('On Shift Now')).toBeNull();
      expect(screen.queryByText('Late Today')).toBeNull();

      // Timeline bars & columns present (`Work Time` header preserved with total shift time value)
      expect(screen.getAllByTestId('shift-timeline-bar').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('Work Time')).toBeInTheDocument();
      expect(screen.getByText('Alex')).toBeInTheDocument();
      const samRow = screen.getByText('Sam').closest('tr');
      expect(samRow).not.toBeNull();
      expect(samRow).toHaveTextContent('9h 0m 0s');
      expect(samRow).toHaveTextContent('45m 0s');
      expect(samRow).not.toHaveTextContent('8h 15m 0s');
      expect(screen.getByText(/regularized/i)).toBeInTheDocument();

      // Click employee alias/button to open Employee Calendar Modal
      fireEvent.click(screen.getByRole('button', { name: /view calendar for denver/i }));
      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some((call) =>
            String(call[0]).includes('/api/admin/attendance/employee/usr_1/monthly')
          )
        ).toBe(true);
      });
    });

    it('renders multi-select Department / Role filter defaulting strictly to BROKER, excludes ADMIN/OWNER, supports selecting Accountant, and handles 0-selected empty prompt', async () => {
      const multiMetaResponse = {
        ...sampleRosterResponse,
        data: {
          ...sampleRosterResponse.data,
          filtersMeta: {
            ...sampleRosterResponse.data.filtersMeta,
            roles: [
              { code: 'BROKER', name: 'Broker' },
              { code: 'ACCOUNTANT', name: 'Accountant' },
            ],
          },
        },
      };

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(multiMetaResponse),
      });
      global.fetch = fetchMock;

      render(<LiveRosterTable />);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalled();
      });

      const firstUrl = String(fetchMock.mock.calls[0][0]);
      expect(firstUrl).toContain('roleCodes=BROKER');
      expect(firstUrl).not.toContain('ACCOUNTANT');

      // Open multi-select dropdown
      fireEvent.click(screen.getByRole('button', { name: /department \/ role/i }));

      const brokerCb = screen.getByRole('checkbox', { name: /broker/i }) as HTMLInputElement;
      const acctCb = screen.getByRole('checkbox', { name: /accountant/i }) as HTMLInputElement;
      expect(brokerCb.checked).toBe(true);
      expect(acctCb.checked).toBe(false);
      expect(screen.queryByRole('checkbox', { name: /^admin$/i })).toBeNull();
      expect(screen.queryByRole('checkbox', { name: /^owner$/i })).toBeNull();

      // Select Accountant as well -> fetches ?...&roleCodes=BROKER,ACCOUNTANT
      fireEvent.click(acctCb);
      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some((call) => String(call[0]).includes('roleCodes=BROKER%2CACCOUNTANT'))
        ).toBe(true);
      });

      // Uncheck both -> shows empty selection prompt with Reset to Broker button
      fireEvent.click(screen.getByRole('checkbox', { name: /broker/i }));
      fireEvent.click(screen.getByRole('checkbox', { name: /accountant/i }));

      expect(screen.getByText(/no department\/role selected/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /reset to broker/i }));

      await waitFor(() => {
        const lastUrl = String(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0]);
        expect(lastUrl).toContain('roleCodes=BROKER');
      });
    });
  });

  describe('AttendanceEditModal', () => {
    const entry = {
      user: {
        id: 'usr_1',
        name: 'Denver Broker',
        email: 'broker@capitalbridgelogistics.com',
        empId: 'EMP001',
        alias: 'Denver',
        role: { id: 'r1', code: 'BROKER', name: 'Broker' },
        designation: null,
      },
      assignedShift: null,
      attendance: {
        id: 'att_1',
        workDate: '2026-11-24',
        firstPunchIn: '2026-11-24T13:30:00.000Z',
        lastPunchOut: null,
        grossMinutes: 0,
        totalBreakMinutes: 0,
        netWorkMinutes: 0,
        isLate: false,
        lateMinutes: 0,
        status: 'ANOMALY_STALE' as const,
        isRegularized: false,
        shift: null,
      },
      breaks: [],
      activeBreak: null,
      auditLogCount: 0,
      liveState: 'ANOMALY_STALE' as const,
    };

    it('shows error when API rejects empty reason and submits valid regularization', async () => {
      const onClose = vi.fn();
      const onRegularized = vi.fn();

      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          json: () =>
            Promise.resolve({
              success: false,
              error: {
                code: 'ADM_REGULARIZATION_REASON_REQUIRED',
                message:
                  'A mandatory explanation is required to edit or regularize an attendance record.',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, record: { id: 'att_1' } }),
        });

      render(
        <AttendanceEditModal
          entry={entry}
          workDate="2026-11-24"
          onClose={onClose}
          onRegularized={onRegularized}
        />
      );

      // Submit without reason -> displays API error
      fireEvent.click(screen.getByRole('button', { name: /save regularization/i }));
      await waitFor(() => {
        expect(
          screen.getByText(/a mandatory explanation is required to edit or regularize/i)
        ).toBeInTheDocument();
      });

      // Provide reason and submit -> succeeds
      fireEvent.change(screen.getByLabelText(/regularization reason/i), {
        target: { value: 'Home power cut verified with team lead' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save regularization/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/attendance/regularize',
          expect.objectContaining({ method: 'POST' })
        );
        expect(onRegularized).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });
  });
});

