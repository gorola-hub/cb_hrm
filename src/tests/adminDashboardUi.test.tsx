import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { AttendanceDonutChart } from '@/components/admin/AttendanceDonutChart';

describe('Phase 11 Step 11.6: Admin Dashboard & Donut Chart UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const sampleDashboardPayload = {
    success: true,
    data: {
      workDate: '2026-12-07',
      isWeekend: false,
      kpis: {
        totalEmployees: 9,
        workingCount: 2,
        onShiftCount: 3,
        presentTodayCount: 6,
        onBreakCount: 1,
        lateCount: 1,
        onLeaveCount: 1,
        staleCount: 1,
        completedCount: 2,
        offlineCount: 2,
      },
      filtersMeta: {
        shifts: [],
        roles: [
          { code: 'BROKER', name: 'Broker' },
          { code: 'ACCOUNTANT', name: 'Accountant' },
        ],
        designations: [],
      },
      donut: {
        totalActive: 9,
        presentCount: 6,
        onLeaveCount: 1,
        absentCount: 2,
        weekOffCount: 0,
      },
      currentlyWorkingAliases: [
        { userId: 'u1', alias: 'Denver', liveState: 'WORKING', status: 'IN_PROGRESS' },
        { userId: 'u5', alias: 'Austin', liveState: 'WORKING', status: 'IN_PROGRESS' },
      ],
      presentTodayEntries: [
        {
          userId: 'u1',
          alias: 'Denver',
          liveState: 'WORKING',
          status: 'IN_PROGRESS',
          firstPunchIn: '2026-12-07T19:00:00+05:30',
          lastPunchOut: null,
          netWorkMinutes: 120,
          completedBreakSeconds: 0,
          activeBreakStart: null,
        },
        {
          userId: 'u2',
          alias: 'Vegas',
          liveState: 'ON_BREAK',
          status: 'IN_PROGRESS',
          firstPunchIn: '2026-12-07T19:00:00+05:30',
          lastPunchOut: null,
          netWorkMinutes: 100,
          completedBreakSeconds: 600,
          activeBreakStart: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        },
        {
          userId: 'u3',
          alias: 'Dallas',
          liveState: 'COMPLETED',
          status: 'P',
          firstPunchIn: '2026-12-07T18:30:00+05:30',
          lastPunchOut: '2026-12-08T03:30:00+05:30',
          grossMinutes: 540,
          netWorkMinutes: 495,
          completedBreakSeconds: 2700,
          activeBreakStart: null,
        },
        {
          userId: 'u4',
          alias: 'Miami',
          liveState: 'COMPLETED',
          status: 'HD',
          firstPunchIn: '2026-12-07T19:00:00+05:30',
          lastPunchOut: '2026-12-07T23:30:00+05:30',
          netWorkMinutes: 270,
          completedBreakSeconds: 0,
          activeBreakStart: null,
        },
        {
          userId: 'u5',
          alias: 'Austin',
          liveState: 'WORKING',
          status: 'IN_PROGRESS',
          firstPunchIn: '2026-12-07T19:10:00+05:30',
          lastPunchOut: null,
          netWorkMinutes: 110,
          completedBreakSeconds: 0,
          activeBreakStart: null,
        },
        {
          userId: 'u10',
          alias: 'Seattle',
          liveState: 'ANOMALY_STALE',
          status: 'ANOMALY_STALE',
          firstPunchIn: '2026-12-06T19:00:00+05:30',
          lastPunchOut: null,
          grossMinutes: 900,
          netWorkMinutes: 0,
          completedBreakSeconds: 0,
          activeBreakStart: null,
        },
      ],
      onBreakEntries: [
        {
          userId: 'u2',
          alias: 'Vegas',
          breakStart: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        },
      ],
      totalBreaksSummary: [
        {
          userId: 'u2',
          alias: 'Vegas',
          breakCount: 2,
          completedBreakMinutes: 10,
          activeBreakStart: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        },
      ],
      pendingLeavesPreview: [
        {
          id: 'lv_1',
          startDate: '2026-12-10',
          endDate: '2026-12-11',
          totalDays: 2,
          leaveType: { code: 'PAID', name: 'Paid Leave' },
          user: { id: 'u6', name: 'Houston User', alias: 'Houston' },
        },
        {
          id: 'lv_2',
          startDate: '2026-12-12',
          endDate: '2026-12-12',
          totalDays: 1,
          leaveType: { code: 'PAID', name: 'Paid Leave' },
          user: { id: 'u7', name: 'Phoenix User', alias: 'Phoenix' },
        },
      ],
      pendingLeaveCount: 3,
      pendingRegularizationsPreview: [
        {
          id: 'reg_1',
          kind: 'ATTENDANCE',
          workDate: '2026-12-06',
          requestedPunchIn: '2026-12-06T19:00:00+05:30',
          requestedPunchOut: '2026-12-07T04:00:00+05:30',
          reason: 'Power outage',
          user: { id: 'u8', name: 'Boston User', alias: 'Boston' },
        },
        {
          id: 'breq_1',
          kind: 'BREAK',
          action: 'ADD',
          workDate: '2026-12-07',
          requestedPunchIn: null,
          requestedPunchOut: null,
          requestedBreakStart: '2026-12-07T20:00:00+05:30',
          requestedBreakEnd: '2026-12-07T20:20:00+05:30',
          reason: 'Missed break log',
          user: { id: 'u9', name: 'Denver User', alias: 'DenverBreak' },
        },
      ],
      pendingRegularizationCount: 2,
    },
  };

  it('TS-ADM-DASH-001: renders Working + Present Today KPIs, Currently Working card, Donut Chart, symmetric Present Today & Daily Break Summary tables, and max-2 previews', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(sampleDashboardPayload),
    });

    render(<AdminDashboard />);

    await waitFor(() => {
      expect(screen.getAllByText('Working').length).toBeGreaterThanOrEqual(1);
    });

    // Replaced KPI labels
    expect(screen.queryByText('On Shift Now')).toBeNull();
    expect(screen.queryByText('Stale / Anomaly')).toBeNull();
    expect(screen.getAllByText('Present Today').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Absent').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Offline')).toBeNull();

    // Donut center count
    expect(screen.getByTestId('donut-total-active')).toHaveTextContent('9');

    // Currently Working card shows ONLY Denver and Austin (not Dallas/Miami/Vegas inside Currently Working)
    const currentlyWorkingCard = screen.getByTestId('currently-working-card');
    expect(currentlyWorkingCard).toHaveTextContent('Currently Working');
    expect(currentlyWorkingCard).toHaveTextContent('Denver');
    expect(currentlyWorkingCard).toHaveTextContent('Austin');
    expect(currentlyWorkingCard).not.toHaveTextContent('Dallas');
    expect(currentlyWorkingCard).not.toHaveTextContent('Miami');
    expect(currentlyWorkingCard).not.toHaveTextContent('Vegas');

    // Symmetric Row 3 tables: Present Today (Agent, Status, Shift Time + punch range) & Daily Break Summary
    const presentTodayCard = screen.getByTestId('present-today-card');
    expect(presentTodayCard).toHaveTextContent('Denver');
    expect(presentTodayCard).toHaveTextContent('Dallas');
    expect(presentTodayCard).toHaveTextContent('Seattle');
    expect(presentTodayCard).toHaveTextContent('18:30 → 03:30');
    // Dallas worked 18:30 -> 03:30 (9h gross) with 45m breaks -> Shift Time MUST show 9h 0m 0s (total time)
    expect(presentTodayCard).toHaveTextContent('9h 0m 0s');
    expect(presentTodayCard).not.toHaveTextContent('8h 15m 0s');
    // Seattle ANOMALY_STALE uses grossMinutes fallback (900m -> 15h 0m 0s)
    expect(presentTodayCard).toHaveTextContent('15h 0m 0s');

    const breakSummaryCard = screen.getByTestId('daily-break-summary-card');
    expect(breakSummaryCard).toHaveTextContent('Daily Break Summary');
    expect(breakSummaryCard).not.toHaveTextContent('Denver');
    expect(breakSummaryCard).toHaveTextContent('Vegas');
    expect(screen.getByText('Currently on Breaks')).toBeInTheDocument();

    // Pending Leave & Regularization previews (attendance + break) with View All links
    expect(screen.getByText('Houston')).toBeInTheDocument();
    expect(screen.getByText('Phoenix')).toBeInTheDocument();
    expect(screen.getByText('Boston')).toBeInTheDocument();
    expect(screen.getByText('DenverBreak')).toBeInTheDocument();
    expect(screen.getByText('BREAK • ADD')).toBeInTheDocument();

    const viewAllLinks = screen.getAllByRole('link', { name: /view all/i });
    const hrefs = viewAllLinks.map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/admin/leaves');
    expect(hrefs).toContain('/admin/regularizations');
  });

  it('AttendanceDonutChart handles zero active employees cleanly without NaN', () => {
    render(
      <AttendanceDonutChart
        totalActive={0}
        presentCount={0}
        onLeaveCount={0}
        absentCount={0}
      />
    );
    expect(screen.getByTestId('donut-total-active')).toHaveTextContent('0');
  });

  it('TS-ADM-POLL-001: silently polls every 3s when visible and refreshes immediately on window focus', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn().mockImplementation(async () => ({
        ok: true,
        json: async () => sampleDashboardPayload,
      }));
      global.fetch = fetchMock;

      const countDashCalls = () =>
        fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/admin/dashboard'))
          .length;

      render(<AdminDashboard />);

      await act(async () => {
        await Promise.resolve();
      });
      expect(countDashCalls()).toBe(1);

      // Advance 3 seconds -> automatic silent poll fires (not waiting 30s)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(countDashCalls()).toBe(2);

      // Window focus triggers immediate silent refresh
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
        await Promise.resolve();
      });
      expect(countDashCalls()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
