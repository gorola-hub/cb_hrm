import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { punchIn, punchOut, getTodayShiftState } from '@/service/attendance.service';
import { startBreak, endBreak } from '@/service/break.service';
import { getUserActiveShift } from '@/repository/attendance.repository';
import { prisma } from '@/lib/prisma';

describe('IST Night-Shift Engine & Attendance Punch-In/Out Core', () => {
  let testUserId: string;

  beforeEach(async () => {
    // Find or ensure test broker exists with assigned SHIFT_1900
    const broker = await prisma.user.findFirst({
      where: { email: 'broker@capitalbridgelogistics.com' },
      include: { employeeShifts: { include: { shift: true } } },
    });

    if (!broker) {
      throw new Error('Test broker does not exist. Please run seed.');
    }

    testUserId = broker.id;

    // Clean up any test attendance records for this user
    await prisma.breakRecord.deleteMany({
      where: { attendanceRecord: { userId: testUserId } },
    });
    await prisma.attendanceRecord.deleteMany({
      where: { userId: testUserId },
    });
  });

  afterAll(async () => {
    await prisma.breakRecord.deleteMany({
      where: { attendanceRecord: { userId: testUserId } },
    });
    await prisma.attendanceRecord.deleteMany({
      where: { userId: testUserId },
    });
    await prisma.$disconnect();
  });

  it('TS-ATT-001: On-time punch-in within grace window anchors workDate to IST date', async () => {
    // 2026-11-24 18:55 IST (13:25 UTC)
    const punchTime = new Date('2026-11-24T13:25:00.000Z');

    const result = await punchIn(testUserId, punchTime);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.record.workDate).toBe('2026-11-24');
      expect(result.record.status).toBe('IN_PROGRESS');
      expect(result.record.isLate).toBe(false);
      expect(result.record.lateMinutes).toBe(0);
      expect(result.record.grossMinutes).toBe(0);
    }
  });

  it('TS-ATT-002: Early arrival up to 120 minutes before shift succeeds with isLate = false', async () => {
    // 2026-11-24 17:15 IST (105 minutes before 19:00 IST start) -> 11:45 UTC
    const earlyPunch = new Date('2026-11-24T11:45:00.000Z');

    const result = await punchIn(testUserId, earlyPunch);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.record.workDate).toBe('2026-11-24');
      expect(result.record.isLate).toBe(false);
      expect(result.record.lateMinutes).toBe(0);
    }
  });

  it('TS-ATT-002b: Rejects punch-in earlier than 120 minutes before shift', async () => {
    // 2026-11-24 16:45 IST (135 mins before 19:00 IST) -> 11:15 UTC
    const tooEarlyPunch = new Date('2026-11-24T11:15:00.000Z');

    const result = await punchIn(testUserId, tooEarlyPunch);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('ATT_TOO_EARLY');
    }
  });

  it('TS-ATT-003: Late punch-in beyond 15-minute grace records isLate = true and lateMinutes', async () => {
    // 2026-11-24 19:35 IST (35 mins after 19:00 IST, past 19:15 grace) -> 14:05 UTC
    const latePunch = new Date('2026-11-24T14:05:00.000Z');

    const result = await punchIn(testUserId, latePunch);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.record.isLate).toBe(true);
      expect(result.record.lateMinutes).toBe(35);
    }
  });

  it('TS-ATT-004: Rejects duplicate punch-in when shift is already active', async () => {
    const punchTime = new Date('2026-11-24T13:25:00.000Z');
    await punchIn(testUserId, punchTime);

    const duplicatePunch = await punchIn(testUserId, new Date('2026-11-24T13:30:00.000Z'));
    expect(duplicatePunch.success).toBe(false);
    if (!duplicatePunch.success) {
      expect(duplicatePunch.error.code).toBe('ATT_ALREADY_PUNCHED_IN');
    }
  });

  it('TS-DATE-001: Shift crossing midnight permanently preserves first punch-in workDate', async () => {
    // In: 2026-10-31 18:50 IST (13:20 UTC)
    const inTime = new Date('2026-10-31T13:20:00.000Z');
    const inResult = await punchIn(testUserId, inTime);
    expect(inResult.success).toBe(true);
    if (!inResult.success) return;

    expect(inResult.record.workDate).toBe('2026-10-31');

    // Out: 2026-11-01 03:35 IST (2026-10-31 22:05 UTC)
    const outTime = new Date('2026-10-31T22:05:00.000Z');
    const outResult = await punchOut(testUserId, outTime);
    expect(outResult.success).toBe(true);
    if (outResult.success) {
      expect(outResult.record.workDate).toBe('2026-10-31');
      expect(outResult.record.grossMinutes).toBe(525);
      expect(outResult.record.netWorkMinutes).toBe(525);
      expect(outResult.record.status).toBe('P');
    }

    // Verify database row for 2026-11-01 does NOT exist
    const nov1Record = await prisma.attendanceRecord.findUnique({
      where: {
        userId_workDate: {
          userId: testUserId,
          workDate: '2026-11-01',
        },
      },
    });
    expect(nov1Record).toBeNull();
  });

  it('TS-CALC-001: Punch-out with >= 450 total (gross) minutes evaluates to Present (P) even if net < 450', async () => {
    // 470 mins total (19:00 IST -> 02:50 IST next day) with 40 mins break -> netWorkMinutes = 430 < 450, gross = 470 >= 450 -> P
    const inTime = new Date('2026-11-24T13:30:00.000Z'); // 19:00 IST
    const outTime = new Date('2026-11-24T21:20:00.000Z'); // 02:50 IST next day
    await punchIn(testUserId, inTime);
    await startBreak(testUserId, new Date('2026-11-24T16:00:00.000Z'));
    await endBreak(testUserId, new Date('2026-11-24T16:40:00.000Z'));

    const outResult = await punchOut(testUserId, outTime);
    expect(outResult.success).toBe(true);
    if (outResult.success) {
      expect(outResult.record.grossMinutes).toBe(470);
      expect(outResult.record.totalBreakMinutes).toBe(40);
      expect(outResult.record.netWorkMinutes).toBe(430);
      expect(outResult.record.status).toBe('P');
    }

    // Exact boundary: 450 total mins -> P
    await prisma.breakRecord.deleteMany({ where: { attendanceRecord: { userId: testUserId } } });
    await prisma.attendanceRecord.deleteMany({ where: { userId: testUserId } });
    await punchIn(testUserId, new Date('2026-11-25T13:30:00.000Z'));
    const boundaryOut = await punchOut(
      testUserId,
      new Date('2026-11-25T13:30:00.000Z'.replace('13:30', '21:00'))
    );
    expect(boundaryOut.success).toBe(true);
    if (boundaryOut.success) {
      expect(boundaryOut.record.grossMinutes).toBe(450);
      expect(boundaryOut.record.status).toBe('P');
    }
  });

  it('TS-CALC-002: Punch-out with 300 to 449 total (gross) minutes evaluates to Half Day (HD) even if net < 300', async () => {
    // 320 mins total with 40 mins break -> netWorkMinutes = 280 < 300, gross = 320 -> HD
    const inTime = new Date('2026-11-24T13:30:00.000Z');
    const outTime = new Date('2026-11-24T18:50:00.000Z'); // +320m
    await punchIn(testUserId, inTime);
    await startBreak(testUserId, new Date('2026-11-24T15:00:00.000Z'));
    await endBreak(testUserId, new Date('2026-11-24T15:40:00.000Z'));

    const outResult = await punchOut(testUserId, outTime);
    expect(outResult.success).toBe(true);
    if (outResult.success) {
      expect(outResult.record.grossMinutes).toBe(320);
      expect(outResult.record.netWorkMinutes).toBe(280);
      expect(outResult.record.status).toBe('HD');
    }

    // Exact boundaries: 449 mins -> HD, 300 mins -> HD
    await prisma.breakRecord.deleteMany({ where: { attendanceRecord: { userId: testUserId } } });
    await prisma.attendanceRecord.deleteMany({ where: { userId: testUserId } });
    await punchIn(testUserId, new Date('2026-11-25T13:30:00.000Z'));
    const upperHd = await punchOut(
      testUserId,
      new Date(new Date('2026-11-25T13:30:00.000Z').getTime() + 449 * 60000)
    );
    expect(upperHd.success).toBe(true);
    if (upperHd.success) expect(upperHd.record.status).toBe('HD');

    await prisma.attendanceRecord.deleteMany({ where: { userId: testUserId } });
    await punchIn(testUserId, new Date('2026-11-26T13:30:00.000Z'));
    const lowerHd = await punchOut(
      testUserId,
      new Date(new Date('2026-11-26T13:30:00.000Z').getTime() + 300 * 60000)
    );
    expect(lowerHd.success).toBe(true);
    if (lowerHd.success) expect(lowerHd.record.status).toBe('HD');
  });

  it('TS-CALC-003: Punch-out with < 300 total (gross) minutes evaluates to Absent (A)', async () => {
    // 299 mins total -> Absent (A)
    const inTime = new Date('2026-11-24T13:30:00.000Z');
    const outTime = new Date(inTime.getTime() + 299 * 60000);
    await punchIn(testUserId, inTime);

    const outResult = await punchOut(testUserId, outTime);
    expect(outResult.success).toBe(true);
    if (outResult.success) {
      expect(outResult.record.status).toBe('A');
      expect(outResult.record.grossMinutes).toBe(299);
      expect(outResult.record.netWorkMinutes).toBe(299);
    }
  });

  it('defaults unassigned BROKER employees to SHIFT_1830 (18:30 - 03:30 IST) and excludes ADMIN from shifts', async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    const tempBrokerId = 'usr_att_test_default_broker';

    await prisma.$executeRaw`
      INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
      VALUES (${tempBrokerId}, 'Unassigned Broker', 'unassigned.att@capitalbridgelogistics.com', 'hash', ${brokerRole.id}, true, NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING
    `;

    try {
      expect(await getUserActiveShift(admin.id, new Date('2026-11-24T13:00:00.000Z'))).toBeNull();

      const defaultShift = await getUserActiveShift(tempBrokerId, new Date('2026-11-24T13:00:00.000Z'));
      expect(defaultShift?.code).toBe('SHIFT_1830');
      expect(defaultShift?.startTime).toBe('18:30');

      const todayState = await getTodayShiftState(tempBrokerId, new Date('2026-11-24T13:00:00.000Z'));
      expect(todayState.assignedShift?.code).toBe('SHIFT_1830');

      // Punch in at 18:50 IST (13:20 UTC) -> 20 mins after 18:30 IST default shift (past 15m grace -> late)
      const latePunch = new Date('2026-11-24T13:20:00.000Z');
      const res = await punchIn(tempBrokerId, latePunch);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.record.shiftId).toBe(defaultShift?.id);
        expect(res.record.isLate).toBe(true);
        expect(res.record.lateMinutes).toBe(20);
      }
    } finally {
      await prisma.breakRecord.deleteMany({ where: { attendanceRecord: { userId: tempBrokerId } } });
      await prisma.attendanceRecord.deleteMany({ where: { userId: tempBrokerId } });
      await prisma.employeeShift.deleteMany({ where: { userId: tempBrokerId } });
      await prisma.$executeRaw`DELETE FROM "users" WHERE "id" = ${tempBrokerId}`;
    }
  });
});

