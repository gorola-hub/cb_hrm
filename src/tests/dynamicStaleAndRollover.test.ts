import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getTodayShiftState } from '@/service/attendance.service';
import { getLiveRoster, markStaleShifts } from '@/service/adminAttendance.service';
import { prisma } from '@/lib/prisma';

describe('Phase 11 Step 11.3: Dynamic Stale (shiftEnd + 3h) & Post-Midnight Operational Rollover', () => {
  let brokerId = '';
  let shift1900Id = '';
  let customShiftId = '';

  async function cleanup() {
    if (brokerId) {
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: brokerId } },
      });
      await prisma.attendanceRecord.deleteMany({
        where: { userId: brokerId },
      });
    }
    if (customShiftId) {
      await prisma.shift.deleteMany({ where: { id: customShiftId } });
      customShiftId = '';
    }
  }

  beforeEach(async () => {
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const shift1900 = await prisma.shift.findUniqueOrThrow({
      where: { code: 'SHIFT_1900' },
    });
    brokerId = broker.id;
    shift1900Id = shift1900.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('TS-STALE-002 (Case A): 9h shift (19:00-04:00) stays IN_PROGRESS at 06:59 IST and turns ANOMALY_STALE at 07:01 IST', async () => {
    const punchInAt = new Date('2026-12-07T19:00:00+05:30');
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-07',
        firstPunchIn: punchInAt,
        status: 'IN_PROGRESS',
      },
    });

    const justBeforeCutoff = new Date('2026-12-08T06:59:00+05:30');
    const beforeState = await getTodayShiftState(brokerId, justBeforeCutoff);
    expect(beforeState.state).toBe('ACTIVE');
    const beforeSweep = await markStaleShifts(justBeforeCutoff, [brokerId]);
    expect(beforeSweep.markedIds).not.toContain(rec.id);

    const justAfterCutoff = new Date('2026-12-08T07:01:00+05:30');
    const afterState = await getTodayShiftState(brokerId, justAfterCutoff);
    expect(afterState.state).toBe('IDLE');
    expect(afterState.staleClosedWorkDate).toBe('2026-12-07');

    const refreshed = await prisma.attendanceRecord.findUnique({ where: { id: rec.id } });
    expect(refreshed?.status).toBe('ANOMALY_STALE');
    expect(refreshed?.lastPunchOut).toBeNull();
  });

  it('TS-STALE-002 (Case B): early arrival (17:30 IST for 19:00 shift) stays IN_PROGRESS at 06:00 IST and turns stale after 07:00 IST', async () => {
    const earlyPunch = new Date('2026-12-07T17:30:00+05:30');
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-07',
        firstPunchIn: earlyPunch,
        status: 'IN_PROGRESS',
      },
    });

    // 06:00 IST = 12h30m since punchIn, but only 2h past 04:00 shift end -> NOT stale yet
    const atSixAm = new Date('2026-12-08T06:00:00+05:30');
    const sweepAtSix = await markStaleShifts(atSixAm, [brokerId]);
    expect(sweepAtSix.markedIds).not.toContain(rec.id);
    const activeAtSix = await getTodayShiftState(brokerId, atSixAm);
    expect(activeAtSix.state).toBe('ACTIVE');

    // 07:01 IST = 3h01m past 04:00 shift end -> ANOMALY_STALE
    const atSevenOhOne = new Date('2026-12-08T07:01:00+05:30');
    const sweepAtSeven = await markStaleShifts(atSevenOhOne, [brokerId]);
    expect(sweepAtSeven.markedIds).toContain(rec.id);
  });

  it('TS-STALE-002 (Case C & D): supports custom 10h shift with open break and 12h fallback when shiftId is null', async () => {
    const customShift = await prisma.shift.create({
      data: {
        code: 'SHIFT_CUSTOM_10H_TEST',
        displayName: '20:00 - 06:00 IST',
        startTime: '20:00',
        durationMins: 600,
        graceMinutes: 15,
      },
    });
    customShiftId = customShift.id;

    const customRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: customShift.id,
        workDate: '2026-12-07',
        firstPunchIn: new Date('2026-12-07T20:00:00+05:30'),
        status: 'IN_PROGRESS',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: customRec.id,
        breakStart: new Date('2026-12-08T01:00:00+05:30'),
      },
    });

    // 08:59 IST (< 06:00 + 3h) -> still IN_PROGRESS
    expect((await markStaleShifts(new Date('2026-12-08T08:59:00+05:30'), [brokerId])).markedIds).not.toContain(
      customRec.id
    );
    // 09:01 IST (> 06:00 + 3h) -> ANOMALY_STALE
    expect((await markStaleShifts(new Date('2026-12-08T09:01:00+05:30'), [brokerId])).markedIds).toContain(
      customRec.id
    );

    // Case D: Unshifted fallback (12h from firstPunchIn)
    const unshiftedRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: null,
        workDate: '2026-12-05',
        firstPunchIn: new Date('2026-12-05T19:00:00+05:30'),
        status: 'IN_PROGRESS',
      },
    });

    expect((await markStaleShifts(new Date('2026-12-06T06:59:00+05:30'), [brokerId])).markedIds).not.toContain(
      unshiftedRec.id
    );
    expect((await markStaleShifts(new Date('2026-12-06T07:01:00+05:30'), [brokerId])).markedIds).toContain(
      unshiftedRec.id
    );
  });

  it('TS-DATE-002: keeps operational workDate on Dec 7 after midnight while shifts run or in morning wrap-up, rolls over at 12:00 IST, and respects explicit date', async () => {
    const shiftRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-07',
        firstPunchIn: new Date('2026-12-07T19:00:00+05:30'),
        status: 'IN_PROGRESS',
      },
    });

    // Case A: 2026-12-08 (Tuesday) 01:30 IST with active Dec 7 shift
    const pastMidnightRoster = await getLiveRoster({
      referenceTime: new Date('2026-12-08T01:30:00+05:30'),
      userScopeIds: [brokerId],
    });
    expect(pastMidnightRoster.workDate).toBe('2026-12-07');

    // Case D: Explicit date overrides auto-resolution
    const explicitRoster = await getLiveRoster({
      date: '2026-12-08',
      referenceTime: new Date('2026-12-08T01:30:00+05:30'),
      userScopeIds: [brokerId],
    });
    expect(explicitRoster.workDate).toBe('2026-12-08');

    // Case B: All shifts punched out (0 open shifts) at 06:00 IST (< 12:00 cutoff) -> still Dec 7
    await prisma.attendanceRecord.update({
      where: { id: shiftRec.id },
      data: {
        lastPunchOut: new Date('2026-12-08T04:00:00+05:30'),
        grossMinutes: 540,
        netWorkMinutes: 540,
        status: 'P',
      },
    });
    const morningRoster = await getLiveRoster({
      referenceTime: new Date('2026-12-08T06:00:00+05:30'),
      userScopeIds: [brokerId],
    });
    expect(morningRoster.workDate).toBe('2026-12-07');

    // Case C: After 12:00 IST cutoff -> rolls over to Dec 8
    const afternoonRoster = await getLiveRoster({
      referenceTime: new Date('2026-12-08T12:05:00+05:30'),
      userScopeIds: [brokerId],
    });
    expect(afternoonRoster.workDate).toBe('2026-12-08');
  });
});
