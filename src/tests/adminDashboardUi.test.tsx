import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
        onShiftCount: 3,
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
        presentCount: 5,
        onLeaveCount: 1,
        absentCount: 3,
        weekOffCount: 0,
      },
      onShiftAliases: [
        { userId: 'u1', alias: 'Denver', liveState: 'WORKING', status: 'IN_PROGRESS' },
        { userId: 'u2', alias: 'Vegas', liveState: 'ON_BREAK', status: 'IN_PROGRESS' },
        { userId: 'u3', alias: 'Dallas', liveState: 'COMPLETED', status: 'P' },
        { userId: 'u4', alias: 'Miami', liveState: 'COMPLETED', status: 'HD' },
        { userId: 'u5', alias: 'Austin', liveState: 'WORKING', status: 'IN_PROGRESS' },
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

  it('TS-ADM-DASH-001: renders 6 KPI cards with Absent, Donut Chart, On-Shift aliases, Break cards, and max-2 request previews with View All', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(sampleDashboardPayload),
    });

    render(<AdminDashboard />);

    await waitFor(() => {
      expect(screen.getByText('On Shift Now')).toBeInTheDocument();
    });

    // Absent instead of Offline
    expect(screen.getAllByText('Absent').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Offline')).toBeNull();

    // Donut center count
    expect(screen.getByTestId('donut-total-active')).toHaveTextContent('9');

    // On Shift aliases
    expect(screen.getByText('Denver')).toBeInTheDocument();
    expect(screen.getByText('Dallas')).toBeInTheDocument();
    expect(screen.getByText('Miami')).toBeInTheDocument();

    // Currently on break + Total breaks summary
    expect(screen.getByText('Currently on Breaks')).toBeInTheDocument();
    expect(screen.getByText('Total Breaks of the Day')).toBeInTheDocument();
    expect(screen.getAllByText('Vegas').length).toBeGreaterThanOrEqual(2);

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
});
