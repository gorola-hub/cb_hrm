import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';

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

import { submitLeaveRequest } from '@/service/leave.service';
import { POST as approveLeavePost } from '@/app/api/admin/leaves/[id]/approve/route';
import { POST as rejectLeavePost } from '@/app/api/admin/leaves/[id]/reject/route';
import { PUT as adjustBalancePut } from '@/app/api/admin/leave-balances/adjust/route';
import { POST as carryForwardPost } from '@/app/api/admin/leave-balances/carry-forward/route';
import { NextRequest } from 'next/server';

function makeRequest(url: string, method = 'GET', body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Phase 13 Step 13.3: Leave & Leave Balance Audit Log Pipeline', () => {
  let adminId = '';
  let adminEmail = '';
  let brokerId = '';
  let broker2Id = '';
  let paidLeaveTypeId = '';
  let cfLeaveTypeId = '';

  const EMP_A_EMAIL = 'leave_audit_a@capitalbridgelogistics.com';
  const EMP_B_EMAIL = 'leave_audit_b@capitalbridgelogistics.com';

  async function cleanup() {
    const ids = [brokerId, broker2Id].filter(Boolean);
    if (ids.length === 0) return;

    await prisma.attendanceAuditLog.deleteMany({
      where: { employeeId: { in: ids } },
    });
    await prisma.leaveRequest.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.leaveBalance.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.attendanceRecord.deleteMany({
      where: { userId: { in: ids } },
    });
  }

  beforeAll(async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { role: { code: 'ADMIN' } },
      include: { role: true },
    });
    const brokerRole = await prisma.role.findUniqueOrThrow({ where: { code: 'BROKER' } });
    const paidType = await prisma.leaveTypeConfig.findUniqueOrThrow({ where: { code: 'PAID' } });

    adminId = admin.id;
    adminEmail = admin.email;
    paidLeaveTypeId = paidType.id;

    const cfType = await prisma.leaveTypeConfig.upsert({
      where: { code: 'AUDIT_CF' },
      update: { allowCarryForward: true, maxCarryForwardDays: 10, isPaid: true, isActive: true },
      create: {
        code: 'AUDIT_CF',
        name: 'Audit Carry Forward Test',
        defaultAnnualDays: 12,
        allowCarryForward: true,
        maxCarryForwardDays: 10,
        isPaid: true,
        isActive: true,
      },
    });
    cfLeaveTypeId = cfType.id;

    const empA = await prisma.user.upsert({
      where: { email: EMP_A_EMAIL },
      update: { dateOfJoining: new Date('2025-01-01'), isActive: true },
      create: {
        id: crypto.randomUUID(),
        email: EMP_A_EMAIL,
        name: 'Leave Audit Emp A',
        passwordHash: 'test-hash',
        roleId: brokerRole.id,
        dateOfJoining: new Date('2025-01-01'),
        isActive: true,
      },
    });
    const empB = await prisma.user.upsert({
      where: { email: EMP_B_EMAIL },
      update: { dateOfJoining: new Date('2026-04-01'), isActive: true },
      create: {
        id: crypto.randomUUID(),
        email: EMP_B_EMAIL,
        name: 'Leave Audit Emp B',
        passwordHash: 'test-hash',
        roleId: brokerRole.id,
        dateOfJoining: new Date('2026-04-01'),
        isActive: true,
      },
    });

    brokerId = empA.id;
    broker2Id = empB.id;
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '127.0.0.1' }));

    await prisma.user.update({ where: { id: brokerId }, data: { dateOfJoining: new Date('2025-01-01') } });
    await prisma.user.update({ where: { id: broker2Id }, data: { dateOfJoining: new Date('2026-04-01') } });

    await cleanup();

    authMock.mockResolvedValue({
      user: {
        id: adminId,
        email: adminEmail,
        role: { code: 'ADMIN', name: 'Admin' },
      },
    });
  });

  afterAll(async () => {
    await cleanup();
    if (cfLeaveTypeId) {
      await prisma.leaveBalance.deleteMany({ where: { leaveTypeId: cfLeaveTypeId } });
      await prisma.leaveTypeConfig.deleteMany({ where: { id: cfLeaveTypeId } });
    }
    const ids = [brokerId, broker2Id].filter(Boolean);
    if (ids.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.$disconnect();
  });

  it('TS-LV-AUD-001: Logs LEAVE approval and rejection atomically with actorId and rejects blank rejection reason', async () => {
    // Ensure sufficient FY 2026 balance
    await prisma.leaveBalance.create({
      data: {
        userId: brokerId,
        leaveTypeId: paidLeaveTypeId,
        year: 2026,
        entitledDays: 12,
        carriedForwardDays: 0,
        adjustedDays: 0,
      },
    });

    const req1 = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveTypeId,
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      reason: 'Medical checkup',
    });
    expect(req1.success).toBe(true);
    if (!req1.success) return;

    const appRes = await approveLeavePost(
      makeRequest(`http://localhost:3001/api/admin/leaves/${req1.leave.id}/approve`, 'POST', {
        adminNotes: 'Approved by Admin',
      }),
      { params: Promise.resolve({ id: req1.leave.id }) }
    );
    expect(appRes.status).toBe(200);

    const approvalLogs = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: brokerId, category: 'LEAVE' },
    });
    expect(approvalLogs).toHaveLength(1);
    expect(approvalLogs[0]).toMatchObject({
      category: 'LEAVE',
      source: 'REQUEST_APPROVAL',
      actorId: adminId,
      changedByRole: 'ADMIN',
      employeeId: brokerId,
      attendanceRecordId: null,
      workDate: '2026-12-10',
      fieldChanged: 'Status',
      newValue: 'APPROVED',
      reason: 'Approved by Admin',
    });
    expect(approvalLogs[0].oldValue).toContain('PENDING');
    expect(approvalLogs[0].oldValue).toContain('2026-12-10');

    // Verify LV attendance records created for Dec 10 & Dec 11
    const lvRecs = await prisma.attendanceRecord.findMany({
      where: { userId: brokerId, workDate: { in: ['2026-12-10', '2026-12-11'] } },
    });
    expect(lvRecs.every((r) => r.status === 'LV')).toBe(true);

    // Submit a second request for rejection
    const req2 = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveTypeId,
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      reason: 'Personal errand',
    });
    expect(req2.success).toBe(true);
    if (!req2.success) return;

    // Blank rejection reason -> 400 and zero new audit rows
    const badReject = await rejectLeavePost(
      makeRequest(`http://localhost:3001/api/admin/leaves/${req2.leave.id}/reject`, 'POST', {
        adminNotes: '   ',
      }),
      { params: Promise.resolve({ id: req2.leave.id }) }
    );
    expect(badReject.status).toBe(400);
    expect(
      await prisma.attendanceAuditLog.count({ where: { employeeId: brokerId, category: 'LEAVE' } })
    ).toBe(1);

    // Valid rejection -> 200 and writes REQUEST_REJECTION row
    const okReject = await rejectLeavePost(
      makeRequest(`http://localhost:3001/api/admin/leaves/${req2.leave.id}/reject`, 'POST', {
        adminNotes: 'Quarter-end freeze',
      }),
      { params: Promise.resolve({ id: req2.leave.id }) }
    );
    expect(okReject.status).toBe(200);

    const allLeaveLogs = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: brokerId, category: 'LEAVE' },
      orderBy: { createdAt: 'asc' },
    });
    expect(allLeaveLogs).toHaveLength(2);
    expect(allLeaveLogs[1]).toMatchObject({
      category: 'LEAVE',
      source: 'REQUEST_REJECTION',
      actorId: adminId,
      changedByRole: 'ADMIN',
      employeeId: brokerId,
      attendanceRecordId: null,
      workDate: '2026-12-14',
      fieldChanged: 'Status',
      newValue: 'REJECTED',
      reason: 'Quarter-end freeze',
    });

    // Duplicate rejection fails 400 LV_INVALID_STATUS and writes zero extra audit rows
    const dupReject = await rejectLeavePost(
      makeRequest(`http://localhost:3001/api/admin/leaves/${req2.leave.id}/reject`, 'POST', {
        adminNotes: 'Second attempt',
      }),
      { params: Promise.resolve({ id: req2.leave.id }) }
    );
    expect(dupReject.status).toBe(400);
    expect((await dupReject.json()).error.code).toBe('LV_INVALID_STATUS');
    expect(
      await prisma.attendanceAuditLog.count({ where: { employeeId: brokerId, category: 'LEAVE' } })
    ).toBe(2);
  });

  it('TS-LV-AUD-002: Requires non-empty notes on manual Leave Balance adjustment (400 LV_EMPTY_REASON) and logs only changed numeric fields', async () => {
    // 1. Blank/whitespace notes rejected with 400 LV_EMPTY_REASON and zero DB mutation/logs
    const emptyRes = await adjustBalancePut(
      makeRequest('http://localhost:3001/api/admin/leave-balances/adjust', 'PUT', {
        userId: brokerId,
        leaveTypeId: paidLeaveTypeId,
        year: 2026,
        adjustedDays: 2.5,
        notes: '   ',
      })
    );
    expect(emptyRes.status).toBe(400);
    const emptyJson = await emptyRes.json();
    expect(emptyJson.error.code).toBe('LV_EMPTY_REASON');

    expect(
      await prisma.attendanceAuditLog.count({
        where: { employeeId: brokerId, category: 'LEAVE_BALANCE' },
      })
    ).toBe(0);

    // 2. Valid adjustment changing adjustedDays 0 -> 2.5
    const okRes = await adjustBalancePut(
      makeRequest('http://localhost:3001/api/admin/leave-balances/adjust', 'PUT', {
        userId: brokerId,
        leaveTypeId: paidLeaveTypeId,
        year: 2026,
        adjustedDays: 2.5,
        notes: 'Comp-off granted for weekend migration',
      })
    );
    expect(okRes.status).toBe(200);

    const logsAfterCreate = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: brokerId, category: 'LEAVE_BALANCE' },
    });
    expect(logsAfterCreate).toHaveLength(1);
    expect(logsAfterCreate[0]).toMatchObject({
      category: 'LEAVE_BALANCE',
      source: 'DIRECT_EDIT',
      actorId: adminId,
      changedByRole: 'ADMIN',
      employeeId: brokerId,
      attendanceRecordId: null,
      fieldChanged: 'PAID Adjusted Days (FY 2026)',
      oldValue: '0d',
      newValue: '2.5d',
      reason: 'Comp-off granted for weekend migration',
    });

    // 3. No-op re-save with identical adjustedDays (2.5) writes ZERO false numeric diff rows
    const noopRes = await adjustBalancePut(
      makeRequest('http://localhost:3001/api/admin/leave-balances/adjust', 'PUT', {
        userId: brokerId,
        leaveTypeId: paidLeaveTypeId,
        year: 2026,
        adjustedDays: 2.5,
        notes: 'Updated administrative note only',
      })
    );
    expect(noopRes.status).toBe(200);
    expect(
      await prisma.attendanceAuditLog.count({
        where: { employeeId: brokerId, category: 'LEAVE_BALANCE' },
      })
    ).toBe(1);
  });

  it('TS-LV-AUD-003: Carry-forward rollover logs only changed balances and is idempotent on repeat runs', async () => {
    // Join Apr 2026 -> 0 monthly accrued in FY 2025, so adjustedDays directly controls unused FY 2025 balance (4d vs 0d)
    await prisma.user.updateMany({
      where: { id: { in: [brokerId, broker2Id] } },
      data: { dateOfJoining: new Date('2026-04-01') },
    });

    await prisma.leaveBalance.create({
      data: {
        userId: brokerId,
        leaveTypeId: cfLeaveTypeId,
        year: 2025,
        entitledDays: 0,
        carriedForwardDays: 0,
        adjustedDays: 4,
      },
    });
    await prisma.leaveBalance.create({
      data: {
        userId: broker2Id,
        leaveTypeId: cfLeaveTypeId,
        year: 2025,
        entitledDays: 0,
        carriedForwardDays: 0,
        adjustedDays: 0,
      },
    });

    // Rollover for Employee A
    const rollA1 = await carryForwardPost(
      makeRequest('http://localhost:3001/api/admin/leave-balances/carry-forward', 'POST', {
        fromYear: 2025,
        toYear: 2026,
        userId: brokerId,
      })
    );
    expect(rollA1.status).toBe(200);

    // Rollover for Employee B (0d -> 0d unchanged)
    const rollB1 = await carryForwardPost(
      makeRequest('http://localhost:3001/api/admin/leave-balances/carry-forward', 'POST', {
        fromYear: 2025,
        toYear: 2026,
        userId: broker2Id,
      })
    );
    expect(rollB1.status).toBe(200);

    const logsA = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: brokerId, category: 'LEAVE_BALANCE', source: 'CARRY_FORWARD' },
    });
    const logsB = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: broker2Id, category: 'LEAVE_BALANCE', source: 'CARRY_FORWARD' },
    });

    const cfLogsA = logsA.filter((l) => l.fieldChanged?.startsWith('AUDIT_CF'));
    const cfLogsB = logsB.filter((l) => l.fieldChanged?.startsWith('AUDIT_CF'));

    expect(cfLogsA).toHaveLength(1);
    expect(cfLogsA[0]).toMatchObject({
      category: 'LEAVE_BALANCE',
      source: 'CARRY_FORWARD',
      actorId: adminId,
      changedByRole: 'ADMIN',
      employeeId: brokerId,
      attendanceRecordId: null,
      fieldChanged: 'AUDIT_CF Carried Forward Days (FY 2026)',
      oldValue: '0d',
      newValue: '4d',
    });
    // Employee B had 0d -> 0d, so zero rows logged
    expect(cfLogsB).toHaveLength(0);

    // Re-running carry-forward immediately writes ZERO duplicate audit rows
    const rollA2 = await carryForwardPost(
      makeRequest('http://localhost:3001/api/admin/leave-balances/carry-forward', 'POST', {
        fromYear: 2025,
        toYear: 2026,
        userId: brokerId,
      })
    );
    expect(rollA2.status).toBe(200);
    const logsAAfter = await prisma.attendanceAuditLog.findMany({
      where: { employeeId: brokerId, category: 'LEAVE_BALANCE', source: 'CARRY_FORWARD' },
    });
    expect(logsAAfter.filter((l) => l.fieldChanged?.startsWith('AUDIT_CF'))).toHaveLength(1);
  });
});
