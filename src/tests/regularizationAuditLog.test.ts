import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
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

import { regularizeAttendance, getAuditLogsLedger } from '@/service/adminAttendance.service';
import {
  submitRegularizationRequest,
  rejectRegularizationRequest,
} from '@/service/regularization.service';
import {
  submitBreakRegularizationRequest,
  approveBreakRegularizationRequest,
  rejectBreakRegularizationRequest,
} from '@/service/breakRegularization.service';
import { GET as auditLogsRouteGet } from '@/app/api/admin/audit-logs/route';
import { POST as approveBreakRoutePost } from '@/app/api/admin/break-regularizations/[id]/approve/route';
import { POST as rejectAttRoutePost } from '@/app/api/admin/regularizations/[id]/reject/route';
import { POST as rejectBreakRoutePost } from '@/app/api/admin/break-regularizations/[id]/reject/route';
import { POST as breakRegSubmitPost } from '@/app/api/break-regularizations/route';

describe('Phase 12 Step 12.3: Read-Only Field-Level Audit Ledger & Backend Security Gates', () => {
  let adminId = '';
  let brokerId = '';
  let shift1900Id = '';

  async function cleanup() {
    if (brokerId) {
      await prisma.breakRegularizationRequest.deleteMany({ where: { userId: brokerId } });
      await prisma.regularizationRequest.deleteMany({ where: { userId: brokerId } });
      await prisma.attendanceAuditLog.deleteMany({
        where: {
          OR: [{ employeeId: brokerId }, { attendanceRecord: { userId: brokerId } }],
        },
      });
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: brokerId } },
      });
      await prisma.attendanceRecord.deleteMany({ where: { userId: brokerId } });
    }
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '127.0.0.1' }));

    const admin = await prisma.user.findFirstOrThrow({ where: { role: { code: 'ADMIN' } } });
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const shift1900 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1900' } });

    adminId = admin.id;
    brokerId = broker.id;
    shift1900Id = shift1900.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('writes one immutable hrm_attendance_audit_logs row per changed field with actor, role, original value, and new value', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-02',
        firstPunchIn: new Date('2026-12-02T20:00:00+05:30'),
        lastPunchOut: new Date('2026-12-03T02:00:00+05:30'),
        grossMinutes: 360,
        totalBreakMinutes: 0,
        netWorkMinutes: 360,
        status: 'HD',
      },
    });

    const res = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-12-02T19:00:00+05:30',
      lastPunchOut: '2026-12-03T04:00:00+05:30',
      breaks: [
        {
          breakStart: '2026-12-02T22:00:00+05:30',
          breakEnd: '2026-12-02T22:15:00+05:30',
        },
      ],
      reason: 'Verified biometric logs for full shift + tea break',
    });
    expect(res.success).toBe(true);

    const ledger = await getAuditLogsLedger({ employeeId: brokerId });
    expect(ledger.length).toBeGreaterThanOrEqual(3);

    const fields = ledger.map((l) => l.fieldChanged);
    expect(fields).toContain('First Punch-In');
    expect(fields).toContain('Last Punch-Out');
    expect(fields).toContain('Break Added');

    const punchOutRow = ledger.find((l) => l.fieldChanged === 'Last Punch-Out');
    expect(punchOutRow?.actorId).toBe(adminId);
    expect(punchOutRow?.actor?.id).toBe(adminId);
    expect(punchOutRow?.changedByRole).toBe('ADMIN');
    expect(punchOutRow?.employeeId).toBe(brokerId);
    expect(punchOutRow?.category).toBe('ATTENDANCE');
    expect(punchOutRow?.source).toBe('DIRECT_EDIT');
    expect(punchOutRow?.oldValue).toContain('02:00');
    expect(punchOutRow?.newValue).toContain('04:00');
    expect(punchOutRow?.reason).toContain('Verified biometric logs');

    const breakRow = ledger.find((l) => l.fieldChanged === 'Break Added');
    expect(breakRow?.category).toBe('BREAK');
    expect(breakRow?.oldValue).toBe('None');
    expect(breakRow?.newValue).toContain('22:00');
  });

  it('enforces backend ADMIN security gates on /api/admin/audit-logs and break regularization endpoints', async () => {
    // Non-admin BROKER denied access to audit ledger and break approve route
    authMock.mockResolvedValue({
      user: { id: brokerId, email: 'broker@capitalbridgelogistics.com', role: { code: 'BROKER' } },
    });

    const auditDenied = await auditLogsRouteGet(
      new Request('http://localhost:3001/api/admin/audit-logs')
    );
    expect(auditDenied.status).toBe(403);

    const approveDenied = await approveBreakRoutePost(
      new Request('http://localhost:3001/api/admin/break-regularizations/req_1/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: 'req_1' }) }
    );
    expect(approveDenied.status).toBe(403);

    // ADMIN blocked from submitting employee break requests
    authMock.mockResolvedValue({
      user: { id: adminId, email: 'admin@capitalbridgelogistics.com', role: { code: 'ADMIN' } },
    });
    const adminSubmitDenied = await breakRegSubmitPost(
      new Request('http://localhost:3001/api/break-regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    expect(adminSubmitDenied.status).toBe(403);

    // ADMIN allowed to read /api/admin/audit-logs
    const auditAllowed = await auditLogsRouteGet(
      new Request('http://localhost:3001/api/admin/audit-logs')
    );
    expect(auditAllowed.status).toBe(200);
  });

  it('records only actually changed fields (ignores sub-minute truncation & skips derived Total Break Minutes)', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-06',
        firstPunchIn: new Date('2026-12-06T23:34:42.310+05:30'),
        lastPunchOut: null,
        grossMinutes: 0,
        totalBreakMinutes: 171,
        netWorkMinutes: 0,
        status: 'IN_PROGRESS',
      },
    });
    const brk1 = await prisma.breakRecord.create({
      data: {
        attendanceRecordId: rec.id,
        breakStart: new Date('2026-12-06T23:35:15.100+05:30'),
        breakEnd: new Date('2026-12-06T23:36:40.200+05:30'),
        durationMinutes: 1,
      },
    });
    const brk2 = await prisma.breakRecord.create({
      data: {
        attendanceRecordId: rec.id,
        breakStart: new Date('2026-12-07T00:11:22.500+05:30'),
        breakEnd: new Date('2026-12-07T03:01:49.800+05:30'),
        durationMinutes: 170,
      },
    });

    // Simulate modal submitting minute-precision values while ONLY editing Break #1 end to 23:40
    const res = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-12-06T23:34:00+05:30',
      lastPunchOut: null,
      breaks: [
        {
          id: brk1.id,
          breakStart: '2026-12-06T23:35:00+05:30',
          breakEnd: '2026-12-06T23:40:00+05:30',
        },
        {
          id: brk2.id,
          breakStart: '2026-12-07T00:11:00+05:30',
          breakEnd: '2026-12-07T03:01:00+05:30',
        },
      ],
      reason: 'Testing break regularization',
    });
    expect(res.success).toBe(true);

    const ledger = await getAuditLogsLedger({ employeeId: brokerId });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].category).toBe('BREAK');
    expect(ledger[0].fieldChanged).toBe('Break #1');
    expect(ledger[0].oldValue).toBe('23:35 -> 23:36 (1m)');
    expect(ledger[0].newValue).toBe('23:35 -> 23:40 (5m)');
  });

  it('does not log derived Total Break Minutes when approving a break regularization request', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-05',
        firstPunchIn: new Date('2026-12-05T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-06T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 10,
        netWorkMinutes: 530,
        status: 'P',
      },
    });
    const brk = await prisma.breakRecord.create({
      data: {
        attendanceRecordId: rec.id,
        breakStart: new Date('2026-12-05T21:00:00+05:30'),
        breakEnd: new Date('2026-12-05T21:10:00+05:30'),
        durationMinutes: 10,
      },
    });

    const req = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: rec.id,
        breakRecordId: brk.id,
        action: 'EDIT',
        requestedBreakStart: '2026-12-05T21:00:00+05:30',
        requestedBreakEnd: '2026-12-05T21:20:00+05:30',
        reason: 'Extended break to 20m',
      },
      new Date('2026-12-06T10:00:00+05:30')
    );
    expect(req.success).toBe(true);
    if (!req.success) return;

    const approved = await approveBreakRegularizationRequest(req.request.id, adminId);
    expect(approved.success).toBe(true);

    const ledger = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-12-05' });
    const fields = ledger.map((l) => l.fieldChanged);
    expect(fields).toContain('Break Edited');
    expect(fields).not.toContain('Total Break Minutes');
  });

  it('logs admin rejection for both Attendance (even with no AttendanceRecord) and Break requests with mandatory reason', async () => {
    // 1. Attendance request on absent day with NO AttendanceRecord yet
    const attReq = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Worked from home',
      },
      new Date('2026-12-06T10:00:00+05:30')
    );
    expect(attReq.success).toBe(true);
    if (!attReq.success) return;

    const attRej = await rejectRegularizationRequest(
      attReq.request.id,
      adminId,
      'No activity logs found for this shift'
    );
    expect(attRej.success).toBe(true);

    const attLogs = await getAuditLogsLedger({
      employeeId: brokerId,
      category: 'ATTENDANCE',
      workDate: '2026-12-04',
    });
    expect(attLogs).toHaveLength(1);
    expect(attLogs[0].source).toBe('REQUEST_REJECTION');
    expect(attLogs[0].newValue).toBe('REJECTED');
    expect(attLogs[0].reason).toBe('No activity logs found for this shift');
    expect(attLogs[0].workDate).toBe('2026-12-04');
    expect(attLogs[0].attendanceRecordId).toBeNull();

    // 2. Break request rejection
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-03',
        firstPunchIn: new Date('2026-12-03T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-04T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 0,
        netWorkMinutes: 540,
        status: 'P',
      },
    });
    const brkReq = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: rec.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T22:00:00+05:30',
        requestedBreakEnd: '2026-12-03T22:20:00+05:30',
        reason: 'Offline break',
      },
      new Date('2026-12-04T10:00:00+05:30')
    );
    expect(brkReq.success).toBe(true);
    if (!brkReq.success) return;

    const brkRej = await rejectBreakRegularizationRequest(
      brkReq.request.id,
      adminId,
      'Break was not pre-approved'
    );
    expect(brkRej.success).toBe(true);

    const brkLogs = await getAuditLogsLedger({
      employeeId: brokerId,
      category: 'BREAK',
      workDate: '2026-12-03',
    });
    expect(brkLogs).toHaveLength(1);
    expect(brkLogs[0].source).toBe('REQUEST_REJECTION');
    expect(brkLogs[0].newValue).toBe('REJECTED');
    expect(brkLogs[0].reason).toBe('Break was not pre-approved');
    expect(brkLogs[0].attendanceRecordId).toBe(rec.id);
  });

  it('edge cases: adding earlier break or removing first break only logs the added/removed break; manual break minutes without intervals still logs', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-01',
        firstPunchIn: new Date('2026-12-01T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-02T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 15,
        netWorkMinutes: 525,
        status: 'P',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: rec.id,
        breakStart: new Date('2026-12-01T22:00:00+05:30'),
        breakEnd: new Date('2026-12-01T22:15:00+05:30'),
        durationMinutes: 15,
      },
    });

    // Add an earlier break 20:00 -> 20:10 while keeping 22:00 -> 22:15 unchanged
    const addRes = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-12-01T19:00:00+05:30',
      lastPunchOut: '2026-12-02T04:00:00+05:30',
      breaks: [
        {
          breakStart: '2026-12-01T20:00:00+05:30',
          breakEnd: '2026-12-01T20:10:00+05:30',
        },
        {
          breakStart: '2026-12-01T22:00:00+05:30',
          breakEnd: '2026-12-01T22:15:00+05:30',
        },
      ],
      reason: 'Added earlier tea break',
    });
    expect(addRes.success).toBe(true);

    const afterAddLogs = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-12-01' });
    expect(afterAddLogs).toHaveLength(1);
    expect(afterAddLogs[0].fieldChanged).toBe('Break Added');
    expect(afterAddLogs[0].newValue).toBe('20:00 -> 20:10 (10m)');

    // Now remove the 20:00 -> 20:10 break, keeping 22:00 -> 22:15 unchanged
    const removeRes = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-12-01T19:00:00+05:30',
      lastPunchOut: '2026-12-02T04:00:00+05:30',
      breaks: [
        {
          breakStart: '2026-12-01T22:00:00+05:30',
          breakEnd: '2026-12-01T22:15:00+05:30',
        },
      ],
      reason: 'Removed duplicate tea break',
    });
    expect(removeRes.success).toBe(true);

    const afterRemoveLogs = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-12-01' });
    expect(afterRemoveLogs).toHaveLength(2);
    expect(afterRemoveLogs[0].fieldChanged).toBe('Break Removed');
    expect(afterRemoveLogs[0].oldValue).toBe('20:00 -> 20:10 (10m)');

    // Manual totalBreakMinutesOverride with NO break intervals logs Total Break Minutes
    const manualRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-11-30',
        firstPunchIn: new Date('2026-11-30T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-01T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 0,
        netWorkMinutes: 540,
        status: 'P',
      },
    });
    const manualRes = await regularizeAttendance(adminId, {
      attendanceRecordId: manualRec.id,
      firstPunchIn: '2026-11-30T19:00:00+05:30',
      lastPunchOut: '2026-12-01T04:00:00+05:30',
      totalBreakMinutesOverride: 30,
      reason: 'Manual break minutes override',
    });
    expect(manualRes.success).toBe(true);
    const manualLogs = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-11-30' });
    expect(manualLogs).toHaveLength(1);
    expect(manualLogs[0].fieldChanged).toBe('Total Break Minutes');
    expect(manualLogs[0].oldValue).toBe('0m');
    expect(manualLogs[0].newValue).toBe('30m');
  });

  it('edge cases: rejection requires mandatory reason via API routes and blocks duplicate rejection', async () => {
    authMock.mockResolvedValue({
      user: { id: adminId, email: 'admin@capitalbridgelogistics.com', role: { code: 'ADMIN' } },
    });

    const attReq = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-11-29',
        requestedPunchIn: '2026-11-29T19:00:00+05:30',
        requestedPunchOut: '2026-11-30T04:00:00+05:30',
        reason: 'Missed punch',
      },
      new Date('2026-12-06T10:00:00+05:30')
    );
    expect(attReq.success).toBe(true);
    if (!attReq.success) return;

    // Empty reason rejected with 400 and no audit log
    const emptyAttRej = await rejectAttRoutePost(
      new Request(`http://localhost:3001/api/admin/regularizations/${attReq.request.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: '   ' }),
      }),
      { params: Promise.resolve({ id: attReq.request.id }) }
    );
    expect(emptyAttRej.status).toBe(400);
    expect(await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-11-29' })).toHaveLength(0);

    // Valid rejection logs audit row
    const validAttRej = await rejectAttRoutePost(
      new Request(`http://localhost:3001/api/admin/regularizations/${attReq.request.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: 'Unverified shift claim' }),
      }),
      { params: Promise.resolve({ id: attReq.request.id }) }
    );
    expect(validAttRej.status).toBe(200);
    const logsAfterFirst = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-11-29' });
    expect(logsAfterFirst).toHaveLength(1);
    expect(logsAfterFirst[0].reason).toBe('Unverified shift claim');

    // Duplicate rejection blocked (no duplicate audit log)
    const dupAttRej = await rejectAttRoutePost(
      new Request(`http://localhost:3001/api/admin/regularizations/${attReq.request.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: 'Second reject' }),
      }),
      { params: Promise.resolve({ id: attReq.request.id }) }
    );
    expect(dupAttRej.status).toBe(400);
    expect(await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-11-29' })).toHaveLength(1);

    // Break rejection route with empty vs valid reason
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-11-28',
        firstPunchIn: new Date('2026-11-28T19:00:00+05:30'),
        lastPunchOut: new Date('2026-11-29T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 0,
        netWorkMinutes: 540,
        status: 'P',
      },
    });
    const brkReq = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: rec.id,
        action: 'ADD',
        requestedBreakStart: '2026-11-28T21:00:00+05:30',
        requestedBreakEnd: '2026-11-28T21:15:00+05:30',
        reason: 'Offline break',
      },
      new Date('2026-12-06T10:00:00+05:30')
    );
    expect(brkReq.success).toBe(true);
    if (!brkReq.success) return;

    const emptyBrkRej = await rejectBreakRoutePost(
      new Request(`http://localhost:3001/api/admin/break-regularizations/${brkReq.request.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: '' }),
      }),
      { params: Promise.resolve({ id: brkReq.request.id }) }
    );
    expect(emptyBrkRej.status).toBe(400);

    const validBrkRej = await rejectBreakRoutePost(
      new Request(`http://localhost:3001/api/admin/break-regularizations/${brkReq.request.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: 'Exceeded break allowance' }),
      }),
      { params: Promise.resolve({ id: brkReq.request.id }) }
    );
    expect(validBrkRej.status).toBe(200);
    const brkLogs = await getAuditLogsLedger({ employeeId: brokerId, workDate: '2026-11-28' });
    expect(brkLogs).toHaveLength(1);
    expect(brkLogs[0].source).toBe('REQUEST_REJECTION');
    expect(brkLogs[0].reason).toBe('Exceeded break allowance');
  });
});
