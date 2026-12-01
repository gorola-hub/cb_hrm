import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getTodayShiftState, punchIn, punchOut } from '@/service/attendance.service';
import { startBreak, endBreak } from '@/service/break.service';
import { prisma } from '@/lib/prisma';

describe('Employee-Side 16-Hour Stale Shift Auto-Detection (BR-IST-004)', () => {
  let brokerId: string;

  beforeEach(async () => {
    const broker = await prisma.user.findFirst({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    if (!broker) {
      throw new Error('Seeded broker user not found');
    }
    brokerId = broker.id;

    await prisma.breakRecord.deleteMany({
      where: { attendanceRecord: { userId: brokerId } },
    });
    await prisma.attendanceRecord.deleteMany({
      where: { userId: brokerId },
    });
  });

  afterAll(async () => {
    if (brokerId) {
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: brokerId } },
      });
      await prisma.attendanceRecord.deleteMany({
        where: { userId: brokerId },
      });
    }
    await prisma.$disconnect();
  });

  it('transitions a >16h unflagged IN_PROGRESS shift to ANOMALY_STALE inside getTodayShiftState and returns IDLE', async () => {
    // Punched in 2026-11-27 20:37 IST (15:07 UTC)
    const punchTime = new Date('2026-11-27T15:07:00.000Z');
    const oldShift = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-27',
        firstPunchIn: punchTime,
        status: 'IN_PROGRESS',
      },
    });

    // Checked ~97h later: 2026-12-01 21:38 IST (16:08 UTC)
    const now = new Date('2026-12-01T16:08:00.000Z');
    const res = await getTodayShiftState(brokerId, now);

    expect(res.state).toBe('IDLE');
    expect(res.record).toBeNull();
    expect(res.staleClosedWorkDate).toBe('2026-11-27');

    const refreshed = await prisma.attendanceRecord.findUnique({ where: { id: oldShift.id } });
    expect(refreshed?.status).toBe('ANOMALY_STALE');
    expect(refreshed?.lastPunchOut).toBeNull();
  });

  it('keeps an IN_PROGRESS shift within <=16 hours as ACTIVE inside getTodayShiftState', async () => {
    // Punched in 8 hours ago
    const punchTime = new Date('2026-12-01T08:00:00.000Z');
    await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-12-01',
        firstPunchIn: punchTime,
        status: 'IN_PROGRESS',
      },
    });

    const now = new Date('2026-12-01T16:00:00.000Z'); // 8h elapsed <= 16h
    const res = await getTodayShiftState(brokerId, now);

    expect(res.state).toBe('ACTIVE');
    expect(res.record?.workDate).toBe('2026-12-01');
    expect(res.staleClosedWorkDate).toBeNull();
  });

  it('auto-marks an unflagged >16h shift as ANOMALY_STALE inside punchIn and allows punching in for the new day', async () => {
    const oldShift = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-27',
        firstPunchIn: new Date('2026-11-27T15:07:00.000Z'),
        status: 'IN_PROGRESS',
      },
    });

    // Punch in on 2026-12-01 19:00 IST (13:30 UTC)
    const newPunch = new Date('2026-12-01T13:30:00.000Z');
    const result = await punchIn(brokerId, newPunch);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.record.workDate).toBe('2026-12-01');
      expect(result.record.status).toBe('IN_PROGRESS');
    }

    const oldUpdated = await prisma.attendanceRecord.findUnique({ where: { id: oldShift.id } });
    expect(oldUpdated?.status).toBe('ANOMALY_STALE');
  });

  it('blocks punchOut, startBreak, and endBreak on a >16h shift and marks it ANOMALY_STALE without fabricating punchOut', async () => {
    const oldShift = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-27',
        firstPunchIn: new Date('2026-11-27T15:07:00.000Z'),
        status: 'IN_PROGRESS',
      },
    });

    const staleCheckTime = new Date('2026-12-01T16:08:00.000Z');

    const brkStart = await startBreak(brokerId, staleCheckTime);
    expect(brkStart.success).toBe(false);
    if (!brkStart.success) {
      expect(brkStart.error.code).toBe('ATT_SHIFT_STALE');
    }

    // Re-open an already stale break test scenario for punchOut & endBreak
    const oldShift2 = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-28',
        firstPunchIn: new Date('2026-11-28T15:07:00.000Z'),
        status: 'IN_PROGRESS',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: oldShift2.id,
        breakStart: new Date('2026-11-28T16:00:00.000Z'),
      },
    });

    const brkEnd = await endBreak(brokerId, staleCheckTime);
    expect(brkEnd.success).toBe(false);
    if (!brkEnd.success) {
      expect(brkEnd.error.code).toBe('ATT_SHIFT_STALE');
    }

    const oldShift3 = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-29',
        firstPunchIn: new Date('2026-11-29T15:07:00.000Z'),
        status: 'IN_PROGRESS',
      },
    });

    const outRes = await punchOut(brokerId, staleCheckTime);
    expect(outRes.success).toBe(false);
    if (!outRes.success) {
      expect(outRes.error.code).toBe('ATT_SHIFT_STALE');
    }

    const checks = await prisma.attendanceRecord.findMany({
      where: { id: { in: [oldShift.id, oldShift2.id, oldShift3.id] } },
    });
    for (const row of checks) {
      expect(row.status).toBe('ANOMALY_STALE');
      expect(row.lastPunchOut).toBeNull();
    }
  });
});

