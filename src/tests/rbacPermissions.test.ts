import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { NextRequest } from 'next/server';

const { authMock, headersMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  headersMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: authMock,
}));

vi.mock('next/headers', () => ({
  headers: headersMock,
}));

import { GET as getDashboard } from '@/app/api/admin/dashboard/route';
import { GET as getAdminAttendance } from '@/app/api/admin/attendance/route';
import { GET as getEmployeeMonthly } from '@/app/api/admin/attendance/employee/[userId]/monthly/route';
import { GET as getAttAuditLogs } from '@/app/api/admin/attendance/[id]/audit-logs/route';
import { POST as regularizePost } from '@/app/api/admin/attendance/regularize/route';
import { GET as getRegularizations } from '@/app/api/admin/regularizations/route';
import { POST as approveRegPost } from '@/app/api/admin/regularizations/[id]/approve/route';
import { POST as rejectRegPost } from '@/app/api/admin/regularizations/[id]/reject/route';
import { GET as getBreakRegularizations } from '@/app/api/admin/break-regularizations/route';
import { POST as approveBreakRegPost } from '@/app/api/admin/break-regularizations/[id]/approve/route';
import { GET as getAuditLogs } from '@/app/api/admin/audit-logs/route';
import { GET as getAdminLeaves } from '@/app/api/admin/leaves/route';
import { POST as approveLeavePost } from '@/app/api/admin/leaves/[id]/approve/route';
import { POST as rejectLeavePost } from '@/app/api/admin/leaves/[id]/reject/route';
import { GET as getLeaveBalances } from '@/app/api/admin/leave-balances/route';
import { PUT as adjustLeaveBalancePut } from '@/app/api/admin/leave-balances/adjust/route';
import { GET as getAdminLeaveTypes, POST as createLeaveTypePost } from '@/app/api/admin/leave-types/route';
import { GET as getPublicLeaveTypes } from '@/app/api/leave-types/route';
import { GET as getMyPermissions } from '@/app/api/users/me/permissions/route';

const HRM_PERMISSION_DEFS = [
  { code: 'attendance:view-all', description: 'View All Attendance', category: 'Attendance' },
  { code: 'attendance:edit', description: 'Edit Attendance & Regularizations', category: 'Attendance' },
  { code: 'attendance:audit-log', description: 'View Attendance & Break Audit Logs', category: 'Attendance' },
  { code: 'shifts:manage', description: 'Manage Shifts & Assignments', category: 'Shifts' },
  { code: 'leave:apply', description: 'Apply Leave', category: 'Leave' },
  { code: 'leave:approve', description: 'Approve & Reject Leave Requests', category: 'Leave' },
  { code: 'leave:manage-balances', description: 'Manage Leave Balances & Rollover', category: 'Leave' },
  { code: 'leave:manage-types', description: 'Manage Leave Types', category: 'Leave' },
  { code: 'leave:audit-log', description: 'View Leave & Balance Audit Logs', category: 'Leave' },
];

function makeRequest(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Phase 13 Step 13.4: Live DB HRM RBAC & Permission Gating', () => {
  const TEST_ROLE_CODE = 'TEST_HRM_RBAC_ROLE';
  let customRoleId = '';
  let customUserId = '';
  const customEmail = 'test_hrm_rbac@capitalbridgelogistics.com';
  let adminId = '';
  let brokerId = '';
  let shiftId = '';
  let paidLeaveTypeId = '';

  async function setCustomRolePermissions(codes: string[]) {
    await prisma.rolePermission.deleteMany({ where: { roleId: customRoleId } });
    for (const perm of HRM_PERMISSION_DEFS) {
      await prisma.rolePermission.create({
        data: {
          id: crypto.randomUUID(),
          roleId: customRoleId,
          permissionCode: perm.code,
          isGranted: codes.includes(perm.code),
        },
      });
    }
  }

  async function cleanupOperationalData() {
    const userIds = [customUserId, brokerId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.breakRegularizationRequest.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.regularizationRequest.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.attendanceAuditLog.deleteMany({
        where: {
          OR: [{ employeeId: { in: userIds } }, { actorId: { in: userIds } }],
        },
      });
      await prisma.leaveRequest.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.leaveBalance.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: { in: userIds } } },
      });
      await prisma.attendanceRecord.deleteMany({ where: { userId: { in: userIds } } });
    }
    await prisma.leaveTypeConfig.deleteMany({ where: { code: 'RBAC_TEST_TYPE' } });
  }

  beforeAll(async () => {
    for (const perm of HRM_PERMISSION_DEFS) {
      await prisma.permission.upsert({
        where: { code: perm.code },
        update: { description: perm.description, category: perm.category },
        create: {
          id: crypto.randomUUID(),
          code: perm.code,
          description: perm.description,
          category: perm.category,
        },
      });
    }

    const admin = await prisma.user.findFirstOrThrow({ where: { role: { code: 'ADMIN' } } });
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const shift = await prisma.shift.findFirstOrThrow();
    const paidType = await prisma.leaveTypeConfig.findUniqueOrThrow({ where: { code: 'PAID' } });

    adminId = admin.id;
    brokerId = broker.id;
    shiftId = shift.id;
    paidLeaveTypeId = paidType.id;

    const existingRole = await prisma.role.findUnique({ where: { code: TEST_ROLE_CODE } });
    const role =
      existingRole ??
      (await prisma.role.create({
        data: {
          id: crypto.randomUUID(),
          code: TEST_ROLE_CODE,
          name: 'Test HRM RBAC Role',
        },
      }));
    customRoleId = role.id;

    const existingUser = await prisma.user.findUnique({ where: { email: customEmail } });
    const user =
      existingUser ??
      (await prisma.user.create({
        data: {
          id: crypto.randomUUID(),
          email: customEmail,
          name: 'RBAC Reviewer',
          passwordHash: 'test-hash',
          roleId: customRoleId,
          isActive: true,
        },
      }));
    if (user.roleId !== customRoleId) {
      await prisma.user.update({ where: { id: user.id }, data: { roleId: customRoleId } });
    }
    customUserId = user.id;
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '127.0.0.1' }));
    await cleanupOperationalData();
    await setCustomRolePermissions([]);

    authMock.mockResolvedValue({
      user: {
        id: customUserId,
        email: customEmail,
        role: { code: TEST_ROLE_CODE, name: 'Test HRM RBAC Role' },
      },
    });
  });

  afterAll(async () => {
    await cleanupOperationalData();
    if (customRoleId) {
      await prisma.rolePermission.deleteMany({ where: { roleId: customRoleId } });
    }
    if (customUserId) {
      await prisma.user.deleteMany({ where: { id: customUserId } });
    }
    if (customRoleId) {
      await prisma.role.deleteMany({ where: { id: customRoleId } });
    }
    await prisma.$disconnect();
  });

  it('TS-RBAC-HRM-001: Enforces live role_permissions across attendance, regularization, leave & leave-type APIs', async () => {
    // 1. With ZERO permissions: all admin routes return 403 AUTH_FORBIDDEN, while GET /api/leave-types stays 200
    const [rDash, rAtt, rMonthly, rRegs, rBRegs, rLeaves, rBal, rLTypes, rPublicTypes] =
      await Promise.all([
        getDashboard(makeRequest('http://localhost:3001/api/admin/dashboard')),
        getAdminAttendance(makeRequest('http://localhost:3001/api/admin/attendance')),
        getEmployeeMonthly(
          makeRequest(`http://localhost:3001/api/admin/attendance/employee/${brokerId}/monthly`),
          { params: Promise.resolve({ userId: brokerId }) }
        ),
        getRegularizations(makeRequest('http://localhost:3001/api/admin/regularizations')),
        getBreakRegularizations(
          makeRequest('http://localhost:3001/api/admin/break-regularizations')
        ),
        getAdminLeaves(makeRequest('http://localhost:3001/api/admin/leaves')),
        getLeaveBalances(makeRequest('http://localhost:3001/api/admin/leave-balances')),
        getAdminLeaveTypes(),
        getPublicLeaveTypes(),
      ]);

    expect(rDash.status).toBe(403);
    expect(rAtt.status).toBe(403);
    expect(rMonthly.status).toBe(403);
    expect(rRegs.status).toBe(403);
    expect(rBRegs.status).toBe(403);
    expect(rLeaves.status).toBe(403);
    expect(rBal.status).toBe(403);
    expect(rLTypes.status).toBe(403);
    expect(rPublicTypes.status).toBe(200);

    // Also /api/users/me/permissions returns []
    const emptyPermsRes = await getMyPermissions();
    expect(emptyPermsRes.status).toBe(200);
    expect((await emptyPermsRes.json()).permissions).toEqual([]);

    // 2. Grant attendance:edit ONLY -> can access regularizations & direct regularize, NOT attendance:view-all or leaves
    await setCustomRolePermissions(['attendance:edit']);
    const meWithAttEdit = await getMyPermissions();
    expect((await meWithAttEdit.json()).permissions).toEqual(['attendance:edit']);

    expect(
      (await getRegularizations(makeRequest('http://localhost:3001/api/admin/regularizations')))
        .status
    ).toBe(200);
    expect(
      (
        await getBreakRegularizations(
          makeRequest('http://localhost:3001/api/admin/break-regularizations')
        )
      ).status
    ).toBe(200);
    expect(
      (await getAdminAttendance(makeRequest('http://localhost:3001/api/admin/attendance'))).status
    ).toBe(403);
    expect((await getAdminLeaves(makeRequest('http://localhost:3001/api/admin/leaves'))).status).toBe(
      403
    );

    // Direct regularize works on broker with attendance:edit
    const directRes = await regularizePost(
      makeRequest('http://localhost:3001/api/admin/attendance/regularize', 'POST', {
        userId: brokerId,
        workDate: '2026-12-03',
        firstPunchIn: '2026-12-03T18:30:00+05:30',
        lastPunchOut: '2026-12-04T03:30:00+05:30',
        status: 'P',
        reason: 'RBAC attendance:edit direct test',
      })
    );
    expect(directRes.status).toBe(200);

    // 3. Grant leave:manage-types -> POST /api/admin/leave-types succeeds
    await setCustomRolePermissions(['leave:manage-types']);
    const ltRes = await createLeaveTypePost(
      makeRequest('http://localhost:3001/api/admin/leave-types', 'POST', {
        code: 'RBAC_TEST_TYPE',
        name: 'RBAC Test Type',
        defaultAnnualDays: 5,
      })
    );
    expect(ltRes.status).toBe(201);
  });

  it('TS-RBAC-HRM-002: Category-scopes GET /api/admin/audit-logs and gates [id]/audit-logs by permission', async () => {
    const attRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId,
        workDate: '2026-12-04',
        firstPunchIn: new Date('2026-12-04T13:00:00Z'),
        status: 'P',
      },
    });

    await prisma.attendanceAuditLog.createMany({
      data: [
        {
          attendanceRecordId: attRec.id,
          workDate: '2026-12-04',
          employeeId: brokerId,
          actorId: adminId,
          changedByRole: 'ADMIN',
          category: 'ATTENDANCE',
          source: 'DIRECT_EDIT',
          fieldChanged: 'Status',
          oldValue: 'A',
          newValue: 'P',
          reason: 'Att change',
          previousValues: {},
          newValues: {},
        },
        {
          attendanceRecordId: null,
          workDate: '2026-12-10',
          employeeId: brokerId,
          actorId: adminId,
          changedByRole: 'ADMIN',
          category: 'LEAVE',
          source: 'REQUEST_APPROVAL',
          fieldChanged: 'Status',
          oldValue: 'PENDING',
          newValue: 'APPROVED',
          reason: 'Leave approved',
          previousValues: {},
          newValues: {},
        },
        {
          attendanceRecordId: null,
          workDate: null,
          employeeId: brokerId,
          actorId: adminId,
          changedByRole: 'ADMIN',
          category: 'LEAVE_BALANCE',
          source: 'DIRECT_EDIT',
          fieldChanged: 'PAID Adjusted Days (FY 2026)',
          oldValue: '0d',
          newValue: '1d',
          reason: 'Bonus',
          previousValues: {},
          newValues: {},
        },
      ],
    });

    // Neither audit perm -> 403
    expect((await getAuditLogs(makeRequest('http://localhost:3001/api/admin/audit-logs'))).status).toBe(
      403
    );
    expect(
      (
        await getAttAuditLogs(makeRequest(`http://localhost:3001/api/admin/attendance/${attRec.id}/audit-logs`), {
          params: Promise.resolve({ id: attRec.id }),
        })
      ).status
    ).toBe(403);

    // Only attendance:audit-log
    await setCustomRolePermissions(['attendance:audit-log']);
    expect(
      (await getAuditLogs(makeRequest('http://localhost:3001/api/admin/audit-logs?category=ATTENDANCE'))).status
    ).toBe(200);
    expect(
      (await getAuditLogs(makeRequest('http://localhost:3001/api/admin/audit-logs?category=LEAVE'))).status
    ).toBe(403);
    const attOnlyUnfiltered = await getAuditLogs(
      makeRequest('http://localhost:3001/api/admin/audit-logs')
    );
    expect(attOnlyUnfiltered.status).toBe(200);
    const attOnlyJson = await attOnlyUnfiltered.json();
    expect(attOnlyJson.logs.length).toBeGreaterThanOrEqual(1);
    expect(
      attOnlyJson.logs.every((l: { category: string }) => ['ATTENDANCE', 'BREAK'].includes(l.category))
    ).toBe(true);

    // Only leave:audit-log
    await setCustomRolePermissions(['leave:audit-log']);
    expect(
      (await getAuditLogs(makeRequest('http://localhost:3001/api/admin/audit-logs?category=LEAVE'))).status
    ).toBe(200);
    expect(
      (await getAuditLogs(makeRequest('http://localhost:3001/api/admin/audit-logs?category=ATTENDANCE'))).status
    ).toBe(403);
    expect(
      (
        await getAttAuditLogs(makeRequest(`http://localhost:3001/api/admin/attendance/${attRec.id}/audit-logs`), {
          params: Promise.resolve({ id: attRec.id }),
        })
      ).status
    ).toBe(403);
    const leaveOnlyUnfiltered = await getAuditLogs(
      makeRequest('http://localhost:3001/api/admin/audit-logs')
    );
    expect(leaveOnlyUnfiltered.status).toBe(200);
    const leaveOnlyJson = await leaveOnlyUnfiltered.json();
    expect(leaveOnlyJson.logs.length).toBeGreaterThanOrEqual(2);
    expect(
      leaveOnlyJson.logs.every((l: { category: string }) =>
        ['LEAVE', 'LEAVE_BALANCE'].includes(l.category)
      )
    ).toBe(true);
  });

  it('TS-RBAC-HRM-003: Scopes /api/admin/dashboard slices to granted permissions', async () => {
    await setCustomRolePermissions(['leave:approve']);
    const res = await getDashboard(makeRequest('http://localhost:3001/api/admin/dashboard'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.data.pendingLeavesPreview)).toBe(true);
    expect(typeof json.data.pendingLeaveCount).toBe('number');
    // Attendance view & regularization slices must not expose unauthorized data
    expect(json.data.kpis).toBeNull();
    expect(json.data.pendingRegularizationsPreview).toEqual([]);
    expect(json.data.pendingRegularizationCount).toBe(0);
  });

  it('TS-RBAC-HRM-004: Blocks non-ADMIN actors from self-approval/rejection/adjustment/regularization with 403 SELF_ACTION_FORBIDDEN', async () => {
    await setCustomRolePermissions(['attendance:edit', 'leave:approve', 'leave:manage-balances']);

    // Create attendance record + regularization + break regularization + leave belonging to customUserId
    const selfAtt = await prisma.attendanceRecord.create({
      data: {
        userId: customUserId,
        shiftId,
        workDate: '2026-12-05',
        firstPunchIn: new Date('2026-12-05T13:00:00Z'),
        status: 'HD',
      },
    });
    const selfReg = await prisma.regularizationRequest.create({
      data: {
        userId: customUserId,
        attendanceRecordId: selfAtt.id,
        workDate: '2026-12-05',
        requestedPunchIn: new Date('2026-12-05T13:00:00Z'),
        requestedPunchOut: new Date('2026-12-05T22:00:00Z'),
        reason: 'Self reg test',
        status: 'PENDING',
      },
    });
    const selfBreakReg = await prisma.breakRegularizationRequest.create({
      data: {
        userId: customUserId,
        attendanceRecordId: selfAtt.id,
        workDate: '2026-12-05',
        action: 'ADD',
        requestedBreakStart: new Date('2026-12-05T15:00:00Z'),
        requestedBreakEnd: new Date('2026-12-05T15:15:00Z'),
        reason: 'Self break reg test',
        status: 'PENDING',
      },
    });
    const selfLeave = await prisma.leaveRequest.create({
      data: {
        userId: customUserId,
        leaveTypeId: paidLeaveTypeId,
        startDate: '2026-12-16',
        endDate: '2026-12-16',
        totalDays: 1,
        reason: 'Self leave test',
        status: 'PENDING',
      },
    });

    const [rDirect, rRegApp, rRegRej, rBreakApp, rLvApp, rLvRej, rBalAdj] = await Promise.all([
      regularizePost(
        makeRequest('http://localhost:3001/api/admin/attendance/regularize', 'POST', {
          attendanceRecordId: selfAtt.id,
          userId: customUserId,
          status: 'P',
          reason: 'Trying self edit',
        })
      ),
      approveRegPost(
        makeRequest(`http://localhost:3001/api/admin/regularizations/${selfReg.id}/approve`, 'POST', {}),
        { params: Promise.resolve({ id: selfReg.id }) }
      ),
      rejectRegPost(
        makeRequest(`http://localhost:3001/api/admin/regularizations/${selfReg.id}/reject`, 'POST', {
          adminNotes: 'Rejecting own reg',
        }),
        { params: Promise.resolve({ id: selfReg.id }) }
      ),
      approveBreakRegPost(
        makeRequest(
          `http://localhost:3001/api/admin/break-regularizations/${selfBreakReg.id}/approve`,
          'POST',
          {}
        ),
        { params: Promise.resolve({ id: selfBreakReg.id }) }
      ),
      approveLeavePost(
        makeRequest(`http://localhost:3001/api/admin/leaves/${selfLeave.id}/approve`, 'POST', {}),
        { params: Promise.resolve({ id: selfLeave.id }) }
      ),
      rejectLeavePost(
        makeRequest(`http://localhost:3001/api/admin/leaves/${selfLeave.id}/reject`, 'POST', {
          adminNotes: 'Rejecting own leave',
        }),
        { params: Promise.resolve({ id: selfLeave.id }) }
      ),
      adjustLeaveBalancePut(
        makeRequest('http://localhost:3001/api/admin/leave-balances/adjust', 'PUT', {
          userId: customUserId,
          leaveTypeId: paidLeaveTypeId,
          year: 2026,
          adjustedDays: 5,
          notes: 'Giving myself extra leave',
        })
      ),
    ]);

    for (const res of [rDirect, rRegApp, rRegRej, rBreakApp, rLvApp, rLvRej, rBalAdj]) {
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe('SELF_ACTION_FORBIDDEN');
    }
  });

  it('TS-RBAC-HRM-006: Live permission revocation takes effect immediately and IP restriction takes precedence', async () => {
    await setCustomRolePermissions(['leave:approve']);
    expect((await getAdminLeaves(makeRequest('http://localhost:3001/api/admin/leaves'))).status).toBe(
      200
    );

    // Revoke permission in DB without changing session -> immediate 403 AUTH_FORBIDDEN
    await setCustomRolePermissions([]);
    const revokedRes = await getAdminLeaves(makeRequest('http://localhost:3001/api/admin/leaves'));
    expect(revokedRes.status).toBe(403);
    expect((await revokedRes.json()).error.code).toBe('AUTH_FORBIDDEN');

    // Grant leave:approve back, but send from an explicitly disabled IP -> 403 IP_RESTRICTED first
    await setCustomRolePermissions(['leave:approve']);
    const blockedIp = await prisma.allowedIp.create({
      data: {
        id: crypto.randomUUID(),
        ipAddress: '198.51.100.77',
        label: 'RBAC Blocked IP Test',
        isActive: false,
        createdByUserId: adminId,
      },
    });
    try {
      headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '198.51.100.77' }));
      const ipBlockedRes = await getAdminLeaves(
        makeRequest('http://localhost:3001/api/admin/leaves')
      );
      expect(ipBlockedRes.status).toBe(403);
      expect((await ipBlockedRes.json()).error.code).toBe('IP_RESTRICTED');
    } finally {
      await prisma.allowedIp.deleteMany({ where: { id: blockedIp.id } });
    }
  });
});
