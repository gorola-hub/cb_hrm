import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const { authMock, getUserPermissionsMock, redirectMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  getUserPermissionsMock: vi.fn(),
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock('@/lib/auth', () => ({
  auth: authMock,
}));

vi.mock('@/service/permission.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/service/permission.service')>();
  return {
    ...actual,
    getUserPermissions: getUserPermissionsMock,
  };
});

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  redirect: redirectMock,
}));

vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ''} />
  ),
}));

import { PermissionsProvider } from '@/components/providers/PermissionProvider';
import { Navbar } from '@/components/layout/Navbar';
import AdminLeavesPage from '@/app/(admin)/admin/leaves/page';
import AdminRegularizationsPage from '@/app/(admin)/admin/regularizations/page';
import { LiveRosterTable } from '@/components/admin/LiveRosterTable';
import { DayDetailModal } from '@/components/attendance/DayDetailModal';
import AdminRegularizationsLayout from '@/app/(admin)/admin/regularizations/layout';
import AdminLeavesLayout from '@/app/(admin)/admin/leaves/layout';
import AdminAttendanceLayout from '@/app/(admin)/admin/attendance/layout';
import AdminShiftsLayout from '@/app/(admin)/admin/shifts/layout';
import { MonthDayAttendance } from '@/service/attendance.service';

describe('Phase 13 Step 13.5: Leave Audit UI & Granular Frontend RBAC Hiding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({
      user: {
        id: 'hr-user-1',
        name: 'HR Reviewer',
        email: 'hr@capitalbridgelogistics.com',
        role: { code: 'HR', name: 'HR Manager' },
      },
    });
  });

  it('TS-LV-AUD-004: /admin/leaves renders 4 tabs when fully permitted and scopes Audit History tab to LEAVE & LEAVE_BALANCE', async () => {
    const fetchMock = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('/api/admin/audit-logs')) {
        return new Response(
          JSON.stringify({
            success: true,
            logs: [
              {
                id: 'lv-log-1',
                category: 'LEAVE_BALANCE',
                source: 'DIRECT_EDIT',
                changedByRole: 'HR',
                workDate: null,
                fieldChanged: 'PAID Adjusted Days (FY 2026)',
                oldValue: '0d',
                newValue: '2.5d',
                reason: 'Weekend migration comp-off',
                createdAt: '2026-12-08T10:00:00.000Z',
                actor: {
                  id: 'hr-1',
                  name: 'HR Manager',
                  email: 'hr@capitalbridgelogistics.com',
                  alias: 'Priya HR',
                  role: { code: 'HR', name: 'HR' },
                },
                employee: {
                  id: 'brk-1',
                  name: 'Denver Jones',
                  email: 'denver@capitalbridgelogistics.com',
                  alias: 'Denver',
                  empId: 'EMP002',
                },
                attendanceRecord: null,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { requests: [], pendingCount: 0, employees: [], year: 2026 },
          leaveTypes: [],
        }),
        { status: 200 }
      );
    });

    render(
      <PermissionsProvider
        permissions={[
          'leave:approve',
          'leave:manage-types',
          'leave:manage-balances',
          'leave:audit-log',
        ]}
      >
        <AdminLeavesPage />
      </PermissionsProvider>
    );

    expect(screen.getByRole('button', { name: 'Leave Requests' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Leave Types' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Employee Balances' })).toBeTruthy();
    const auditBtn = screen.getByRole('button', { name: 'Audit History' });
    expect(auditBtn).toBeTruthy();

    fireEvent.click(auditBtn);

    await waitFor(() => {
      const auditUrls = fetchMock.mock.calls
        .map((c) => c[0].toString())
        .filter((u) => u.startsWith('/api/admin/audit-logs'));
      expect(auditUrls.some((u) => u.includes('category=LEAVE_ALL'))).toBe(true);
    });

    expect(await screen.findByText('Weekend migration comp-off')).toBeTruthy();
    expect(screen.getByText('PAID Adjusted Days (FY 2026)')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'LEAVE' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'LEAVE_BALANCE' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'ATTENDANCE' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'BREAK' })).toBeNull();

    // Clicking LEAVE_BALANCE pill requests ?category=LEAVE_BALANCE
    fireEvent.click(screen.getByRole('tab', { name: 'LEAVE_BALANCE' }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => c[0].toString());
      expect(urls.some((u) => u === '/api/admin/audit-logs?category=LEAVE_BALANCE')).toBe(true);
    });
  });

  it('TS-RBAC-HRM-005 (Navbar & Admin Layouts): Navbar shows only permitted links/badges and sub-route layouts redirect unauthorized users', async () => {
    const hrUser = {
      id: 'hr-user-1',
      name: 'HR Manager',
      email: 'hr@capitalbridgelogistics.com',
      role: { code: 'HR', name: 'HR' },
    };

    const { rerender } = render(
      <PermissionsProvider permissions={['leave:approve', 'leave:audit-log']}>
        <Navbar user={hrUser} initialPendingLeaveCount={4} initialPendingRegularizationCount={7} />
      </PermissionsProvider>
    );

    expect(screen.getByText('Leave Approvals')).toBeTruthy();
    expect(screen.getByLabelText('4 pending leave requests')).toBeTruthy();
    expect(screen.queryByText('Attendance')).toBeNull();
    expect(screen.queryByText('Shifts')).toBeNull();
    expect(screen.queryByText('Regularizations')).toBeNull();

    // Zero admin perms -> zero admin nav links
    rerender(
      <PermissionsProvider permissions={[]}>
        <Navbar user={hrUser} initialPendingLeaveCount={4} initialPendingRegularizationCount={7} />
      </PermissionsProvider>
    );
    expect(screen.queryByText('Leave Approvals')).toBeNull();
    expect(screen.queryByText('Regularizations')).toBeNull();

    // SSR Layout Guards
    getUserPermissionsMock.mockResolvedValue(['attendance:view-all']);
    await expect(
      AdminRegularizationsLayout({ children: <div>Child</div> })
    ).rejects.toThrow('NEXT_REDIRECT:/dashboard');
    await expect(AdminLeavesLayout({ children: <div>Child</div> })).rejects.toThrow(
      'NEXT_REDIRECT:/dashboard'
    );
    await expect(AdminShiftsLayout({ children: <div>Child</div> })).rejects.toThrow(
      'NEXT_REDIRECT:/dashboard'
    );

    // attendance:view-all IS allowed into AdminAttendanceLayout
    const attLayoutRes = await AdminAttendanceLayout({ children: <div>OK_ATT</div> });
    expect(attLayoutRes).toBeTruthy();

    getUserPermissionsMock.mockResolvedValue(['leave:approve']);
    await expect(AdminAttendanceLayout({ children: <div>Child</div> })).rejects.toThrow(
      'NEXT_REDIRECT:/dashboard'
    );
  });

  it('TS-RBAC-HRM-005 (Page Tabs): Hides unauthorized tabs and selects first permitted tab by default', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            logs: [],
            data: { requests: [], pendingCount: 0, employees: [], year: 2026 },
          }),
          { status: 200 }
        )
    );

    // Regularizations page with attendance:edit ONLY -> hides Audit History tab
    const { rerender } = render(
      <PermissionsProvider permissions={['attendance:edit']}>
        <AdminRegularizationsPage />
      </PermissionsProvider>
    );
    expect(screen.getByRole('tab', { name: 'Regularization Requests' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Audit History' })).toBeNull();

    // Leaves page with leave:manage-balances + leave:audit-log ONLY -> hides Requests & Types tabs
    rerender(
      <PermissionsProvider permissions={['leave:manage-balances', 'leave:audit-log']}>
        <AdminLeavesPage />
      </PermissionsProvider>
    );
    expect(screen.queryByRole('button', { name: 'Leave Requests' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Leave Types' })).toBeNull();
    const balBtn = screen.getByRole('button', { name: 'Employee Balances' });
    expect(balBtn).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Audit History' })).toBeTruthy();
    // Employee Balances is rendered immediately as default active tab
    expect(await screen.findByLabelText(/Financial Year/i)).toBeTruthy();
  });

  it('TS-RBAC-HRM-005 (Roster & DayDetailModal): Hides Regularize and Audit buttons based on attendance:edit and attendance:audit-log', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            workDate: '2026-12-08',
            isWeekend: false,
            kpis: {
              totalEmployees: 1,
              onShiftCount: 1,
              onBreakCount: 0,
              lateCount: 0,
              onLeaveCount: 0,
              staleCount: 0,
              completedCount: 0,
              offlineCount: 0,
            },
            filtersMeta: { shifts: [], roles: [{ code: 'BROKER', name: 'Broker' }], designations: [] },
            roster: [
              {
                user: {
                  id: 'brk-1',
                  name: 'Denver',
                  email: 'denver@cb.com',
                  empId: 'E1',
                  alias: 'Denver',
                  role: { id: 'r1', code: 'BROKER', name: 'Broker' },
                  designation: null,
                },
                assignedShift: null,
                attendance: {
                  id: 'att-1',
                  workDate: '2026-12-08',
                  firstPunchIn: '2026-12-08T13:30:00Z',
                  lastPunchOut: null,
                  grossMinutes: 60,
                  totalBreakMinutes: 0,
                  netWorkMinutes: 60,
                  isLate: false,
                  lateMinutes: 0,
                  status: 'IN_PROGRESS',
                  isRegularized: false,
                },
                breaks: [],
                activeBreak: null,
                auditLogCount: 3,
                liveState: 'WORKING',
              },
            ],
          },
        }),
        { status: 200 }
      )
    );

    // 1. attendance:view-all ONLY -> hides both Regularize & Audit buttons
    const { rerender } = render(
      <PermissionsProvider permissions={['attendance:view-all']}>
        <LiveRosterTable />
      </PermissionsProvider>
    );

    await screen.findByText('Denver');
    expect(screen.queryByLabelText('Regularize attendance for Denver')).toBeNull();
    expect(screen.queryByLabelText(/View audit logs for Denver/)).toBeNull();

    // 2. attendance:view-all + attendance:edit -> shows Regularize WITHOUT Audit
    rerender(
      <PermissionsProvider permissions={['attendance:view-all', 'attendance:edit']}>
        <LiveRosterTable />
      </PermissionsProvider>
    );
    expect(screen.getByLabelText('Regularize attendance for Denver')).toBeTruthy();
    expect(screen.queryByLabelText(/View audit logs for Denver/)).toBeNull();

    // 3. DayDetailModal adminTargetEmployee read-only when missing attendance:edit
    const mockDay: MonthDayAttendance = {
      id: 'att-1',
      date: '2026-12-08',
      dayNumber: 8,
      dayOfWeek: 'Tuesday',
      isWeekend: false,
      status: 'P',
      firstPunchIn: new Date('2026-12-08T13:30:00.000Z'),
      lastPunchOut: new Date('2026-12-08T22:30:00.000Z'),
      grossMinutes: 540,
      totalBreakMinutes: 0,
      netWorkMinutes: 540,
      isLate: false,
      lateMinutes: 0,
      isRegularized: false,
      shift: null,
      breaks: [],
    };

    const { rerender: rerenderModal } = render(
      <PermissionsProvider permissions={['attendance:view-all']}>
        <DayDetailModal
          day={mockDay}
          readOnly
          adminTargetEmployee={{ userId: 'brk-1', alias: 'Denver', roleCode: 'BROKER' }}
          onClose={vi.fn()}
        />
      </PermissionsProvider>
    );
    expect(screen.queryByText('Regularize Attendance & Breaks')).toBeNull();

    rerenderModal(
      <PermissionsProvider permissions={['attendance:view-all', 'attendance:edit']}>
        <DayDetailModal
          day={mockDay}
          readOnly
          adminTargetEmployee={{ userId: 'brk-1', alias: 'Denver', roleCode: 'BROKER' }}
          onClose={vi.fn()}
        />
      </PermissionsProvider>
    );
    expect(screen.getByText('Regularize Attendance & Breaks')).toBeTruthy();
  });

  it('TS-NAV-RESP-001: Navbar collapses desktop links below 1000px and shows only permitted page links in hamburger drawer', () => {
    const brokerUser = {
      id: 'brk-1',
      name: 'Denver',
      email: 'denver@capitalbridgelogistics.com',
      role: { code: 'BROKER', name: 'Broker' },
    };

    const { container, rerender } = render(
      <PermissionsProvider permissions={[]}>
        <Navbar user={brokerUser} />
      </PermissionsProvider>
    );

    const desktopNav = container.querySelector('nav');
    expect(desktopNav?.className).toContain('min-[1000px]:flex');
    expect(desktopNav?.className).toContain('hidden');

    const menuBtn = screen.getByRole('button', { name: /open menu/i });
    expect(menuBtn.className).toContain('min-[1000px]:hidden');
    expect(screen.queryByTestId('mobile-nav-drawer')).toBeNull();

    // Open hamburger -> shows Dashboard & Leaves ONLY inside drawer (never Open CRM)
    fireEvent.click(menuBtn);
    const drawer = screen.getByTestId('mobile-nav-drawer');
    expect(drawer.className).toContain('min-[1000px]:hidden');
    expect(drawer).toHaveTextContent('Dashboard');
    expect(drawer).toHaveTextContent('Leaves');
    expect(drawer).not.toHaveTextContent('Attendance');
    expect(drawer).not.toHaveTextContent('Open CRM');

    // Clicking a drawer link closes it
    const drawerDashboard = drawer.querySelector('a[href="/dashboard"]') as HTMLElement;
    fireEvent.click(drawerDashboard);
    expect(screen.queryByTestId('mobile-nav-drawer')).toBeNull();

    // HR user with leave:approve sees Dashboard + Leave Approvals + badge inside hamburger
    const hrUser = {
      id: 'hr-1',
      name: 'Priya',
      email: 'priya@capitalbridgelogistics.com',
      role: { code: 'HR', name: 'HR' },
    };
    rerender(
      <PermissionsProvider permissions={['leave:approve']}>
        <Navbar user={hrUser} initialPendingLeaveCount={3} />
      </PermissionsProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /open menu/i }));
    const hrDrawer = screen.getByTestId('mobile-nav-drawer');
    expect(hrDrawer).toHaveTextContent('Dashboard');
    expect(hrDrawer).toHaveTextContent('Leave Approvals');
    expect(hrDrawer).toHaveTextContent('3');
    expect(hrDrawer).not.toHaveTextContent('Attendance');
    expect(hrDrawer).not.toHaveTextContent('Shifts');
    expect(hrDrawer).not.toHaveTextContent('Regularizations');
  });
});
