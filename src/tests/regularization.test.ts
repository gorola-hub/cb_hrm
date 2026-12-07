import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  submitRegularizationRequest,
  cancelMyRegularization,
  approveRegularizationRequest,
  rejectRegularizationRequest,
  listAdminRegularizations,
  getMyRegularizations,
} from '@/service/regularization.service';
import { prisma } from '@/lib/prisma';

describe('Phase 11 Step 11.4: Employee Regularization Requests Service', () => {
  let brokerId = '';
  let adminId = '';
  const otherBrokerId = 'usr_p11_reg_other_broker';
  let shift1900Id = '';

  async function cleanup() {
    const ids = [brokerId, otherBrokerId].filter(Boolean);
    if (ids.length > 0) {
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

  beforeAll(async () => {
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    const shift1900 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1900' } });

    brokerId = broker.id;
    adminId = admin.id;
    shift1900Id = shift1900.id;

    await prisma.$executeRaw`
      INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
      VALUES (${otherBrokerId}, 'Other Reg Broker', 'other.reg.p11@capitalbridgelogistics.com', 'hash', ${brokerRole.id}, true, NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING
    `;
  });

  beforeEach(async () => {
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$executeRaw`DELETE FROM "users" WHERE "id" = ${otherBrokerId}`;
    await prisma.$disconnect();
  });

  it('TS-REQ-REG-001: submits regularization for ANOMALY_STALE shift with open break, and Admin approval closes break, sets P + isRegularized, and writes AuditLog', async () => {
    const staleRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-06',
        firstPunchIn: new Date('2026-12-06T19:00:00+05:30'),
        status: 'ANOMALY_STALE',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: staleRec.id,
        breakStart: new Date('2026-12-07T03:00:00+05:30'),
      },
    });

    const refNow = new Date('2026-12-07T18:00:00+05:30');
    const submitted = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-06',
        requestedPunchIn: '2026-12-06T19:00:00+05:30',
        requestedPunchOut: '2026-12-07T04:00:00+05:30',
        reason: 'Internet outage before punch-out',
      },
      refNow
    );

    expect(submitted.success).toBe(true);
    if (!submitted.success) return;
    expect(submitted.request.status).toBe('PENDING');
    expect(submitted.request.attendanceRecordId).toBe(staleRec.id);

    const adminList = await listAdminRegularizations('PENDING');
    expect(adminList.pendingCount).toBeGreaterThanOrEqual(1);

    const approved = await approveRegularizationRequest(submitted.request.id, adminId, {
      adminNotes: 'Verified with shift lead',
    });
    expect(approved.success).toBe(true);
    if (!approved.success) return;
    expect(approved.request.status).toBe('APPROVED');
    expect(approved.record.status).toBe('P');
    expect(approved.record.isRegularized).toBe(true);
    expect(approved.record.totalBreakMinutes).toBe(60);
    expect(approved.record.netWorkMinutes).toBe(480);

    const logs = await prisma.attendanceAuditLog.findMany({
      where: { attendanceRecordId: staleRec.id },
    });
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs[0].adminId).toBe(adminId);
  });

  it('TS-REQ-REG-002: submits regularization for unpunched Absent (A) weekday and creates attendance + audit log on approval', async () => {
    const refNow = new Date('2026-12-07T18:00:00+05:30');
    const submitted = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T18:55:00+05:30',
        requestedPunchOut: '2026-12-05T03:30:00+05:30',
        reason: 'Biometric / portal login issue',
      },
      refNow
    );

    expect(submitted.success).toBe(true);
    if (!submitted.success) return;
    expect(submitted.request.attendanceRecordId).toBeNull();

    const approved = await approveRegularizationRequest(submitted.request.id, adminId);
    expect(approved.success).toBe(true);
    if (!approved.success) return;
    expect(approved.record.workDate).toBe('2026-12-04');
    expect(approved.record.isRegularized).toBe(true);
    expect(approved.record.status).toBe('P');

    const logs = await prisma.attendanceAuditLog.findMany({
      where: { attendanceRecordId: approved.record.id },
    });
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect((logs[0].previousValues as Record<string, unknown>).existed).toBe(false);
  });

  it('TS-REQ-REG-003 & TS-REQ-REG-004: enforces validation, duplicate guard, ownership, rejection notes, and re-submission after reject/cancel', async () => {
    const refNow = new Date('2026-12-07T18:00:00+05:30');

    // Blank reason
    const blankRes = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: '   ',
      },
      refNow
    );
    expect(blankRes.success).toBe(false);
    if (!blankRes.success) expect(blankRes.error.code).toBe('REG_EMPTY_REASON');

    // Invalid time range
    const badRange = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-04T18:00:00+05:30',
        reason: 'Missed punch',
      },
      refNow
    );
    expect(badRange.success).toBe(false);
    if (!badRange.success) expect(badRange.error.code).toBe('REG_INVALID_TIME_RANGE');

    // Future date
    const futureRes = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-10',
        requestedPunchIn: '2026-12-10T19:00:00+05:30',
        requestedPunchOut: '2026-12-11T04:00:00+05:30',
        reason: 'Future shift',
      },
      refNow
    );
    expect(futureRes.success).toBe(false);
    if (!futureRes.success) expect(futureRes.error.code).toBe('REG_FUTURE_DATE_FORBIDDEN');

    // Valid submit + duplicate guard
    const first = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'First request',
      },
      refNow
    );
    expect(first.success).toBe(true);
    if (!first.success) return;

    const dup = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Duplicate',
      },
      refNow
    );
    expect(dup.success).toBe(false);
    if (!dup.success) expect(dup.error.code).toBe('REG_DUPLICATE_PENDING');

    // Other user cannot cancel
    const forbiddenCancel = await cancelMyRegularization(otherBrokerId, first.request.id);
    expect(forbiddenCancel.success).toBe(false);
    if (!forbiddenCancel.success) expect(forbiddenCancel.error.code).toBe('REG_FORBIDDEN');

    // Owner cancels -> re-submit allowed
    const cancelled = await cancelMyRegularization(brokerId, first.request.id);
    expect(cancelled.success).toBe(true);

    const second = await submitRegularizationRequest(
      brokerId,
      {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Second try',
      },
      refNow
    );
    expect(second.success).toBe(true);
    if (!second.success) return;

    // Reject without notes fails
    const badReject = await rejectRegularizationRequest(second.request.id, adminId, '  ');
    expect(badReject.success).toBe(false);
    if (!badReject.success) expect(badReject.error.code).toBe('REG_EMPTY_REASON');

    // Reject with notes succeeds without creating attendance
    const goodReject = await rejectRegularizationRequest(
      second.request.id,
      adminId,
      'No shift log verified'
    );
    expect(goodReject.success).toBe(true);
    expect(
      await prisma.attendanceRecord.findUnique({
        where: { userId_workDate: { userId: brokerId, workDate: '2026-12-04' } },
      })
    ).toBeNull();

    const myList = await getMyRegularizations(brokerId);
    expect(myList.length).toBe(2);
  });
});
