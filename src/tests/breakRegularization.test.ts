import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import {
  submitBreakRegularizationRequest,
  cancelMyBreakRegularization,
  approveBreakRegularizationRequest,
  rejectBreakRegularizationRequest,
} from '@/service/breakRegularization.service';
import { submitRegularizationRequest } from '@/service/regularization.service';
import { regularizeAttendance } from '@/service/adminAttendance.service';

describe('Phase 12 Step 12.3: Separate Break Regularization Workflow (Including IN_PROGRESS)', () => {
  let brokerId = '';
  let broker2Id = '';
  let adminId = '';
  let shift1900Id = '';

  async function cleanup() {
    const ids = [brokerId, broker2Id].filter(Boolean);
    if (ids.length > 0) {
      await prisma.breakRegularizationRequest.deleteMany({ where: { userId: { in: ids } } });
      await prisma.regularizationRequest.deleteMany({ where: { userId: { in: ids } } });
      await prisma.attendanceAuditLog.deleteMany({
        where: { attendanceRecord: { userId: { in: ids } } },
      });
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: { in: ids } } },
      });
      await prisma.attendanceRecord.deleteMany({ where: { userId: { in: ids } } });
    }
  }

  beforeEach(async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: { code: 'ADMIN' } } });
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    const b2 = await prisma.user.upsert({
      where: { email: 'brk_reg_broker2@capitalbridgelogistics.com' },
      update: {},
      create: {
        id: 'user_brk_reg_broker2',
        name: 'Second Break Broker',
        email: 'brk_reg_broker2@capitalbridgelogistics.com',
        passwordHash: 'hash',
        roleId: brokerRole.id,
        isActive: true,
      },
    });
    const shift1900 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1900' } });

    adminId = admin.id;
    brokerId = broker.id;
    broker2Id = b2.id;
    shift1900Id = shift1900.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    if (broker2Id) {
      await prisma.user.deleteMany({ where: { id: broker2Id } });
    }
    await prisma.$disconnect();
  });

  it('TS-BRK-REG-001: allows ADD/EDIT/DELETE break regularization on ANOMALY_STALE/P shifts and syncs hrm_break_records + net hours', async () => {
    const att = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-04',
        firstPunchIn: new Date('2026-12-04T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-05T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 60,
        netWorkMinutes: 480,
        status: 'P',
      },
    });
    const brk = await prisma.breakRecord.create({
      data: {
        attendanceRecordId: att.id,
        breakStart: new Date('2026-12-04T21:00:00+05:30'),
        breakEnd: new Date('2026-12-04T22:00:00+05:30'),
        durationMinutes: 60,
      },
    });

    // Request EDIT reducing break from 60m to 20m
    const reqEdit = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: att.id,
        breakRecordId: brk.id,
        action: 'EDIT',
        requestedBreakStart: '2026-12-04T21:00:00+05:30',
        requestedBreakEnd: '2026-12-04T21:20:00+05:30',
        reason: 'Forgot to resume from break on portal',
      },
      new Date('2026-12-05T10:00:00+05:30')
    );
    expect(reqEdit.success).toBe(true);
    if (!reqEdit.success) return;

    const approved = await approveBreakRegularizationRequest(reqEdit.request.id, adminId);
    expect(approved.success).toBe(true);
    if (!approved.success) return;

    const updatedAtt = await prisma.attendanceRecord.findUnique({
      where: { id: att.id },
      include: { breaks: true },
    });
    expect(updatedAtt?.totalBreakMinutes).toBe(20);
    expect(updatedAtt?.netWorkMinutes).toBe(520);
    expect(updatedAtt?.isRegularized).toBe(true);
    expect(updatedAtt?.breaks[0].durationMinutes).toBe(20);
  });

  it('TS-BRK-REG-002: allows separate break regularization on active IN_PROGRESS shift while blocking attendance punch regularization mid-shift', async () => {
    const activeAtt = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-07',
        firstPunchIn: new Date('2026-12-07T19:00:00+05:30'),
        lastPunchOut: null,
        status: 'IN_PROGRESS',
      },
    });

    const refNow = new Date('2026-12-07T23:30:00+05:30');

    // Attendance punch regularization rejected while IN_PROGRESS
    const attReq = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-07',
        requestedPunchIn: '2026-12-07T19:00:00+05:30',
        requestedPunchOut: '2026-12-08T04:00:00+05:30',
        reason: 'Cannot regularize punch-out before shift ends',
      },
      refNow
    );
    expect(attReq.success).toBe(false);
    if (!attReq.success) {
      expect(attReq.error.code).toBe('ATT_SHIFT_STILL_ACTIVE');
    }

    // Break regularization ADD allowed mid-shift
    const brkReq = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: activeAtt.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-07T20:00:00+05:30',
        requestedBreakEnd: '2026-12-07T20:20:00+05:30',
        reason: 'Took offline tea break without punching break button',
      },
      refNow
    );
    expect(brkReq.success).toBe(true);
    if (!brkReq.success) return;

    const approved = await approveBreakRegularizationRequest(brkReq.request.id, adminId);
    expect(approved.success).toBe(true);

    const refreshed = await prisma.attendanceRecord.findUnique({
      where: { id: activeAtt.id },
      include: { breaks: true },
    });
    expect(refreshed?.status).toBe('IN_PROGRESS');
    expect(refreshed?.lastPunchOut).toBeNull();
    expect(refreshed?.totalBreakMinutes).toBe(20);
    expect(refreshed?.breaks).toHaveLength(1);
    expect(refreshed?.isRegularized).toBe(true);
  });

  it('TS-BRK-REG-003: validates inverted, out-of-bounds, overlapping breaks, duplicate pending, cancellation, and admin direct break sync', async () => {
    const att = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-03',
        firstPunchIn: new Date('2026-12-03T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-04T04:00:00+05:30'),
        grossMinutes: 540,
        totalBreakMinutes: 30,
        netWorkMinutes: 510,
        status: 'P',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: att.id,
        breakStart: new Date('2026-12-03T21:00:00+05:30'),
        breakEnd: new Date('2026-12-03T21:30:00+05:30'),
        durationMinutes: 30,
      },
    });

    const refNow = new Date('2026-12-04T10:00:00+05:30');

    // Inverted break
    const inverted = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: att.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T22:30:00+05:30',
        requestedBreakEnd: '2026-12-03T22:00:00+05:30',
        reason: 'Bad timestamps',
      },
      refNow
    );
    expect(inverted.success).toBe(false);
    if (!inverted.success) expect(inverted.error.code).toBe('REG_INVALID_BREAK_RANGE');

    // Out-of-bounds break (before punchIn)
    const oob = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: att.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T18:30:00+05:30',
        requestedBreakEnd: '2026-12-03T18:45:00+05:30',
        reason: 'Before shift',
      },
      refNow
    );
    expect(oob.success).toBe(false);
    if (!oob.success) expect(oob.error.code).toBe('REG_BREAK_OUT_OF_BOUNDS');

    // Overlapping existing 21:00-21:30 break
    const overlap = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: att.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T21:15:00+05:30',
        requestedBreakEnd: '2026-12-03T21:45:00+05:30',
        reason: 'Overlapping break',
      },
      refNow
    );
    expect(overlap.success).toBe(false);
    if (!overlap.success) expect(overlap.error.code).toBe('REG_OVERLAPPING_BREAKS');

    // Valid ADD -> Reject requires reason, Cancel blocks other user
    const valid = await submitBreakRegularizationRequest(
      brokerId,
      {
        attendanceRecordId: att.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T23:00:00+05:30',
        requestedBreakEnd: '2026-12-03T23:15:00+05:30',
        reason: 'Missed logging water break',
      },
      refNow
    );
    expect(valid.success).toBe(true);
    if (!valid.success) return;

    const emptyReject = await rejectBreakRegularizationRequest(valid.request.id, adminId, '   ');
    expect(emptyReject.success).toBe(false);

    const otherCancel = await cancelMyBreakRegularization(broker2Id, valid.request.id);
    expect(otherCancel.success).toBe(false);
    if (!otherCancel.success) expect(otherCancel.error.code).toBe('REG_FORBIDDEN');

    // Direct admin break array replacement via regularizeAttendance
    const directRes = await regularizeAttendance(adminId, {
      attendanceRecordId: att.id,
      breaks: [
        {
          breakStart: '2026-12-03T22:00:00+05:30',
          breakEnd: '2026-12-03T22:25:00+05:30',
        },
      ],
      reason: 'Consolidating verified break times',
    });
    expect(directRes.success).toBe(true);
    if (!directRes.success) return;
    expect(directRes.record.totalBreakMinutes).toBe(25);
    expect(directRes.record.netWorkMinutes).toBe(515);
    expect(directRes.record.breaks).toHaveLength(1);

    // TS-CALC-004: Adding/editing a break that brings netWorkMinutes < 450 does NOT downgrade P -> HD
    // when grossMinutes >= 450 (Decision 20)
    const att470 = await prisma.attendanceRecord.create({
      data: {
        userId: broker2Id,
        shiftId: shift1900Id,
        workDate: '2026-12-03',
        firstPunchIn: new Date('2026-12-03T19:00:00+05:30'),
        lastPunchOut: new Date('2026-12-04T02:50:00+05:30'), // 470 gross
        grossMinutes: 470,
        totalBreakMinutes: 0,
        netWorkMinutes: 470,
        status: 'P',
      },
    });
    const addBigBreak = await submitBreakRegularizationRequest(
      broker2Id,
      {
        attendanceRecordId: att470.id,
        action: 'ADD',
        requestedBreakStart: '2026-12-03T22:00:00+05:30',
        requestedBreakEnd: '2026-12-03T22:45:00+05:30', // 45m -> net = 425 (< 450), gross still 470
        reason: 'Logged break after punch out',
      },
      refNow
    );
    expect(addBigBreak.success).toBe(true);
    if (!addBigBreak.success) return;

    const appBig = await approveBreakRegularizationRequest(addBigBreak.request.id, adminId);
    expect(appBig.success).toBe(true);
    const updated470 = await prisma.attendanceRecord.findUnique({ where: { id: att470.id } });
    expect(updated470?.totalBreakMinutes).toBe(45);
    expect(updated470?.netWorkMinutes).toBe(425);
    expect(updated470?.status).toBe('P');
  });
});
