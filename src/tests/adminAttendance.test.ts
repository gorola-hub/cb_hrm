import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  markStaleShifts,
  getLiveRoster,
  regularizeAttendance,
  getAttendanceAuditLogs,
  getAdminDashboardSnapshot,
} from '@/service/adminAttendance.service';
import { getISTDateString } from '@/lib/dateUtils';
import { prisma } from '@/lib/prisma';

describe('Admin Attendance Command Center & Regularization (Phase 8)', () => {
  let brokerId: string;
  let adminId: string;
  const broker2Id = 'usr_adm_test_broker2';
  const accountantId = 'usr_adm_test_acct';
  const ownerId = 'usr_adm_test_owner';
  let createdAcctRole = false;
  let createdOwnerRole = false;

  async function cleanup() {
    const userIds = [brokerId, adminId, broker2Id, accountantId, ownerId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.attendanceAuditLog.deleteMany({
        where: { attendanceRecord: { userId: { in: userIds } } },
      });
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: { in: userIds } } },
      });
      await prisma.attendanceRecord.deleteMany({
        where: { userId: { in: userIds } },
      });
    }
  }

  beforeAll(async () => {
    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    let acctRole = await prisma.role.findFirst({ where: { code: 'ACCOUNTANT' } });
    if (!acctRole) {
      acctRole = await prisma.role.create({
        data: { id: 'role_adm_test_acct', code: 'ACCOUNTANT', name: 'Accountant' },
      });
      createdAcctRole = true;
    }
    let ownerRole = await prisma.role.findFirst({ where: { code: 'OWNER' } });
    if (!ownerRole) {
      ownerRole = await prisma.role.create({
        data: { id: 'role_adm_test_owner', code: 'OWNER', name: 'Owner' },
      });
      createdOwnerRole = true;
    }

    await prisma.$executeRaw`
      INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
      VALUES
        (${broker2Id}, 'Second Test Broker', 'broker2.adm.test@capitalbridgelogistics.com', 'hash', ${brokerRole.id}, true, NOW(), NOW()),
        (${accountantId}, 'Test Accountant', 'acct.adm.test@capitalbridgelogistics.com', 'hash', ${acctRole.id}, true, NOW(), NOW()),
        (${ownerId}, 'Test Owner', 'owner.adm.test@capitalbridgelogistics.com', 'hash', ${ownerRole.id}, true, NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING
    `;
  });

  beforeEach(async () => {
    const broker = await prisma.user.findFirst({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const admin = await prisma.user.findFirst({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    if (!broker || !admin) throw new Error('Seeded broker/admin not found');
    brokerId = broker.id;
    adminId = admin.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.employeeShift.deleteMany({
      where: { userId: { in: [broker2Id, accountantId, ownerId] } },
    });
    await prisma.leaveBalance.deleteMany({
      where: { userId: { in: [broker2Id, accountantId, ownerId] } },
    });
    await prisma.$executeRaw`
      DELETE FROM "users" WHERE "id" IN (${broker2Id}, ${accountantId}, ${ownerId})
    `;
    if (createdAcctRole) {
      await prisma.role.deleteMany({ where: { id: 'role_adm_test_acct' } });
    }
    if (createdOwnerRole) {
      await prisma.role.deleteMany({ where: { id: 'role_adm_test_owner' } });
    }
    await prisma.$disconnect();
  });

  it('TS-STALE-001: Marks IN_PROGRESS shifts > 16 hours old as ANOMALY_STALE without inventing punch-out', async () => {
    // Shift 1: punched in 17 hours before referenceTime
    const referenceTime = new Date('2026-11-26T15:00:00.000Z');
    const seventeenHoursAgo = new Date(referenceTime.getTime() - 17 * 60 * 60 * 1000);
    const tenHoursAgo = new Date(referenceTime.getTime() - 10 * 60 * 60 * 1000);

    const staleRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-25',
        firstPunchIn: seventeenHoursAgo,
        status: 'IN_PROGRESS',
      },
    });

    const freshRec = await prisma.attendanceRecord.create({
      data: {
        userId: adminId,
        workDate: '2026-11-26',
        firstPunchIn: tenHoursAgo,
        status: 'IN_PROGRESS',
      },
    });

    const result = await markStaleShifts(referenceTime, [brokerId, adminId]);
    expect(result.markedCount).toBe(1);
    expect(result.markedIds).toContain(staleRec.id);

    const updatedStale = await prisma.attendanceRecord.findUnique({ where: { id: staleRec.id } });
    const updatedFresh = await prisma.attendanceRecord.findUnique({ where: { id: freshRec.id } });

    expect(updatedStale?.status).toBe('ANOMALY_STALE');
    expect(updatedStale?.lastPunchOut).toBeNull();
    expect(updatedFresh?.status).toBe('IN_PROGRESS');
  });

  it('FR-ADM-001 & FR-ADM-002: Returns live roster KPIs, break states, and supports multi-filtering', async () => {
    const workDate = '2026-11-26';
    const shift = await prisma.shift.findUnique({ where: { code: 'SHIFT_1900' } });

    // Broker is ON_BREAK and Late
    const brokerAtt = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift?.id ?? null,
        workDate,
        firstPunchIn: new Date('2026-11-26T14:00:00.000Z'), // 19:30 IST (late)
        isLate: true,
        lateMinutes: 30,
        status: 'IN_PROGRESS',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: brokerAtt.id,
        breakStart: new Date('2026-11-26T14:30:00.000Z'),
      },
    });

    // Second broker is on Approved Leave
    await prisma.attendanceRecord.create({
      data: {
        userId: broker2Id,
        workDate,
        firstPunchIn: new Date('2026-11-25T18:30:00.000Z'),
        status: 'LV',
      },
    });

    const allRoster = await getLiveRoster({
      date: workDate,
      referenceTime: new Date('2026-11-26T15:00:00.000Z'),
      userScopeIds: [brokerId, broker2Id],
    });

    expect(allRoster.workDate).toBe(workDate);
    expect(allRoster.kpis.onShiftCount).toBeGreaterThanOrEqual(1);
    expect(allRoster.kpis.onBreakCount).toBeGreaterThanOrEqual(1);
    expect(allRoster.kpis.lateCount).toBeGreaterThanOrEqual(1);
    expect(allRoster.kpis.onLeaveCount).toBeGreaterThanOrEqual(1);

    const brokerEntry = allRoster.roster.find((r) => r.user.id === brokerId);
    expect(brokerEntry?.liveState).toBe('ON_BREAK');
    expect(brokerEntry?.activeBreak).not.toBeNull();

    // Filter by status = ON_BREAK
    const onBreakFiltered = await getLiveRoster({
      date: workDate,
      status: 'ON_BREAK',
      referenceTime: new Date('2026-11-26T15:00:00.000Z'),
      userScopeIds: [brokerId, broker2Id],
    });
    expect(onBreakFiltered.roster.every((r) => r.liveState === 'ON_BREAK')).toBe(true);
    expect(onBreakFiltered.roster.some((r) => r.user.id === brokerId)).toBe(true);

    // Filter by search
    const searchFiltered = await getLiveRoster({
      date: workDate,
      search: 'broker@capitalbridgelogistics.com',
      referenceTime: new Date('2026-11-26T15:00:00.000Z'),
      userScopeIds: [brokerId, broker2Id],
    });
    expect(searchFiltered.roster).toHaveLength(1);
    expect(searchFiltered.roster[0].user.id).toBe(brokerId);
  });

  it('TS-REG-001: Regularizes attendance, recalculates net hours, and records immutable audit log', async () => {
    const firstIn = new Date('2026-11-24T13:30:00.000Z'); // 19:00 IST
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-24',
        firstPunchIn: firstIn,
        totalBreakMinutes: 30,
        status: 'A',
      },
    });

    const punchOutTime = new Date('2026-11-24T22:00:00.000Z'); // 03:30 IST next day (510 gross, 480 net -> P)
    const res = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: firstIn.toISOString(),
      lastPunchOut: punchOutTime.toISOString(),
      reason: 'Home power cut verified with team lead',
    });

    expect(res.success).toBe(true);
    if (!res.success) return;

    expect(res.record.isRegularized).toBe(true);
    expect(res.record.status).toBe('P');
    expect(res.record.grossMinutes).toBe(510);
    expect(res.record.netWorkMinutes).toBe(480);

    const auditResult = await getAttendanceAuditLogs(rec.id);
    expect(auditResult.success).toBe(true);
    if (auditResult.success) {
      expect(auditResult.logs.length).toBeGreaterThanOrEqual(1);
      expect(auditResult.logs[0].actorId).toBe(adminId);
      expect(auditResult.logs[0].reason).toBe('Home power cut verified with team lead');
      expect((auditResult.logs[0].previousValues as Record<string, unknown>).status).toBe('A');
      expect((auditResult.logs[0].newValues as Record<string, unknown>).status).toBe('P');
    }

    // TS-CALC-004: Regularization evaluates status on grossMinutes even when breaks push netWorkMinutes < 450
    const heavyBreakRes = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-11-24T13:30:00.000Z',
      lastPunchOut: '2026-11-24T21:20:00.000Z', // 470m gross, 30m break -> 440m net (< 450), still P!
      reason: 'Verify total shift time status threshold on regularization',
    });
    expect(heavyBreakRes.success).toBe(true);
    if (heavyBreakRes.success) {
      expect(heavyBreakRes.record.grossMinutes).toBe(470);
      expect(heavyBreakRes.record.netWorkMinutes).toBe(440);
      expect(heavyBreakRes.record.status).toBe('P');
    }
  });

  it('TS-REG-002: Rejects regularization with empty or whitespace reason', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-24',
        firstPunchIn: new Date('2026-11-24T13:30:00.000Z'),
        status: 'A',
      },
    });

    const res = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      status: 'P',
      reason: '   ',
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.code).toBe('ADM_REGULARIZATION_REASON_REQUIRED');
      expect(res.error.message).toBe(
        'A mandatory explanation is required to edit or regularize an attendance record.'
      );
    }
  });

  it('Edge cases: regularizes missing offline record, auto-closes open break, and rejects punchOut < punchIn', async () => {
    // 1. Missing record creation + regularization
    const created = await regularizeAttendance(adminId, {
      userId: brokerId,
      workDate: '2026-11-23',
      firstPunchIn: '2026-11-23T13:30:00.000Z',
      lastPunchOut: '2026-11-23T22:00:00.000Z',
      reason: 'Biometric outage manual entry',
    });
    expect(created.success).toBe(true);
    if (!created.success) return;
    expect(created.record.isRegularized).toBe(true);
    expect(created.record.status).toBe('P');

    // 2. Open break auto-close on stale shift regularization
    const staleWithBreak = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate: '2026-11-25',
        firstPunchIn: new Date('2026-11-25T13:30:00.000Z'),
        totalBreakMinutes: 10,
        status: 'ANOMALY_STALE',
      },
    });
    const openBrk = await prisma.breakRecord.create({
      data: {
        attendanceRecordId: staleWithBreak.id,
        breakStart: new Date('2026-11-25T21:40:00.000Z'),
      },
    });

    const closedRes = await regularizeAttendance(adminId, {
      attendanceRecordId: staleWithBreak.id,
      firstPunchIn: '2026-11-25T13:30:00.000Z',
      lastPunchOut: '2026-11-25T22:00:00.000Z', // closes 20m open break -> 30m total, 510 gross, 480 net -> P
      reason: 'Forgot to end break and punch out',
    });
    expect(closedRes.success).toBe(true);
    if (closedRes.success) {
      expect(closedRes.record.totalBreakMinutes).toBe(30);
      expect(closedRes.record.netWorkMinutes).toBe(480);
      expect(closedRes.record.status).toBe('P');
    }
    const updatedBreak = await prisma.breakRecord.findUnique({ where: { id: openBrk.id } });
    expect(updatedBreak?.breakEnd).not.toBeNull();
    expect(updatedBreak?.durationMinutes).toBe(20);

    // 3. Invalid punchOut < punchIn
    const badTime = await regularizeAttendance(adminId, {
      attendanceRecordId: staleWithBreak.id,
      firstPunchIn: '2026-11-25T22:00:00.000Z',
      lastPunchOut: '2026-11-25T13:30:00.000Z',
      reason: 'Invalid timestamps test',
    });
    expect(badTime.success).toBe(false);
  });

  it('defaults unassigned employees to SHIFT_1830 in getLiveRoster and regularizeAttendance while honoring explicit assignments', async () => {
    const shift1830 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1830' } });
    const shift1900 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1900' } });

    await prisma.employeeShift.deleteMany({ where: { userId: { in: [brokerId, broker2Id] } } });
    await prisma.employeeShift.create({
      data: {
        userId: brokerId,
        shiftId: shift1900.id,
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      },
    });

    const rosterRes = await getLiveRoster({ date: '2026-11-26' });
    const broker2Entry = rosterRes.roster.find((r) => r.user.id === broker2Id);
    const brokerEntry = rosterRes.roster.find((r) => r.user.id === brokerId);

    expect(broker2Entry?.assignedShift?.code).toBe('SHIFT_1830');
    expect(brokerEntry?.assignedShift?.code).toBe('SHIFT_1900');

    // Regularizing an unassigned employee uses SHIFT_1830 (18:30 IST start)
    // 18:55 IST (13:25 UTC) -> 25 mins late relative to 18:30 IST
    const reg = await regularizeAttendance(adminId, {
      userId: broker2Id,
      workDate: '2026-11-26',
      firstPunchIn: '2026-11-26T13:25:00.000Z',
      lastPunchOut: '2026-11-26T22:25:00.000Z',
      reason: 'Manual entry for unassigned employee',
    });
    expect(reg.success).toBe(true);
    if (reg.success) {
      expect(reg.record.shiftId).toBe(shift1830.id);
      expect(reg.record.isLate).toBe(true);
      expect(reg.record.lateMinutes).toBe(25);
    }
  });

  it('excludes ADMIN and OWNER from roster, filtersMeta.roles, and KPIs; defaults strictly to BROKER and supports multi-role filter', async () => {
    const workDate = '2026-11-26';

    await prisma.attendanceRecord.createMany({
      data: [
        {
          userId: accountantId,
          workDate,
          firstPunchIn: new Date('2026-11-26T13:30:00.000Z'),
          status: 'LV',
        },
        {
          userId: adminId,
          workDate,
          firstPunchIn: new Date('2026-11-26T13:30:00.000Z'),
          status: 'IN_PROGRESS',
        },
        {
          userId: ownerId,
          workDate,
          firstPunchIn: new Date('2026-11-26T13:30:00.000Z'),
          status: 'IN_PROGRESS',
        },
      ],
    });

    // 1. Default call (no roleCodes) returns ONLY BROKER — excludes ACCOUNTANT, ADMIN, OWNER
    const defaultRes = await getLiveRoster({ date: workDate });
    const metaCodes = defaultRes.filtersMeta.roles.map((r) => r.code);
    expect(metaCodes).not.toContain('ADMIN');
    expect(metaCodes).not.toContain('OWNER');
    expect(metaCodes).toContain('BROKER');
    expect(metaCodes).toContain('ACCOUNTANT');

    expect(defaultRes.roster.every((r) => r.user.role.code === 'BROKER')).toBe(true);
    expect(defaultRes.roster.some((r) => r.user.id === accountantId)).toBe(false);
    expect(defaultRes.roster.some((r) => r.user.id === adminId)).toBe(false);
    expect(defaultRes.roster.some((r) => r.user.id === ownerId)).toBe(false);
    expect(defaultRes.kpis.onLeaveCount).toBe(0);
    expect(defaultRes.kpis.onShiftCount).toBe(0);

    // 2. Multi-role ['BROKER', 'ACCOUNTANT'] includes both without ADMIN/OWNER
    await prisma.employeeShift.deleteMany({ where: { userId: accountantId } });
    const multiRes = await getLiveRoster({
      date: workDate,
      roleCodes: ['BROKER', 'ACCOUNTANT'],
    });
    expect(multiRes.roster.some((r) => r.user.id === brokerId)).toBe(true);
    const acctEntry = multiRes.roster.find((r) => r.user.id === accountantId);
    expect(acctEntry).toBeDefined();
    expect(acctEntry?.assignedShift).toBeNull();
    expect(multiRes.roster.some((r) => r.user.id === adminId)).toBe(false);
    expect(multiRes.roster.some((r) => r.user.id === ownerId)).toBe(false);
    expect(multiRes.kpis.onLeaveCount).toBe(1);

    // 3. Guard: explicitly passing ADMIN or OWNER is rejected
    await expect(
      getLiveRoster({ date: workDate, roleCodes: ['ADMIN'] })
    ).rejects.toThrow(/admin|owner|forbidden|invalid/i);
    await expect(
      getLiveRoster({ date: workDate, roleCodes: ['BROKER', 'OWNER'] })
    ).rejects.toThrow(/admin|owner|forbidden|invalid/i);
  });

  it('computes strict workingCount (excludes ON_BREAK & COMPLETED), presentTodayCount (includes ANOMALY_STALE, excludes LV), currentlyWorkingAliases, and 0-break rows in totalBreaksSummary', async () => {
    const workDate = getISTDateString();
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
    const yesterdayStale = new Date(Date.now() - 20 * 60 * 60 * 1000);

    const workingRec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        workDate,
        firstPunchIn: twoHoursAgo,
        status: 'IN_PROGRESS',
      },
    });
    const breakRec = await prisma.attendanceRecord.create({
      data: {
        userId: broker2Id,
        workDate,
        firstPunchIn: twoHoursAgo,
        status: 'IN_PROGRESS',
      },
    });
    await prisma.breakRecord.create({
      data: {
        attendanceRecordId: breakRec.id,
        breakStart: thirtyMinsAgo,
      },
    });
    await prisma.attendanceRecord.create({
      data: {
        userId: accountantId,
        workDate,
        firstPunchIn: yesterdayStale,
        status: 'ANOMALY_STALE',
      },
    });

    const snap = await getAdminDashboardSnapshot({
      date: workDate,
      roleCodes: ['BROKER', 'ACCOUNTANT'],
    });

    // Strict working = 1 (brokerId only; broker2Id is ON_BREAK; accountantId is ANOMALY_STALE)
    expect(snap.kpis?.workingCount).toBe(1);
    // Present Today includes WORKING + ON_BREAK + ANOMALY_STALE = 3
    expect(snap.kpis?.presentTodayCount).toBe(3);
    expect(snap.donut?.presentCount).toBe(3);

    // Currently Working aliases must contain ONLY brokerId
    expect(snap.currentlyWorkingAliases.map((a) => a.userId)).toEqual([brokerId]);

    // Present Today table includes all 3 punched-in records and exposes grossMinutes
    expect(snap.presentTodayEntries.map((p) => p.userId).sort()).toEqual(
      [brokerId, broker2Id, accountantId].sort()
    );
    const closedSnapEntry = snap.presentTodayEntries.find((p) => p.userId === accountantId);
    expect((closedSnapEntry as { grossMinutes?: number } | undefined)?.grossMinutes).toBeDefined();

    // Daily Break Summary includes strictly employees who took >= 1 break (broker2Id only)
    expect(snap.totalBreaksSummary.map((b) => b.userId)).toEqual([broker2Id]);
    expect(snap.totalBreaksSummary[0]?.breakCount).toBe(1);

    // Punched-out COMPLETED shift leaves Currently Working but stays in Present Today
    await prisma.attendanceRecord.update({
      where: { id: workingRec.id },
      data: {
        lastPunchOut: new Date(),
        grossMinutes: 120,
        netWorkMinutes: 120,
        status: 'P',
      },
    });
    const afterOut = await getAdminDashboardSnapshot({
      date: workDate,
      roleCodes: ['BROKER', 'ACCOUNTANT'],
    });
    expect(afterOut.kpis?.workingCount).toBe(0);
    expect(afterOut.currentlyWorkingAliases).toHaveLength(0);
    expect(afterOut.kpis?.presentTodayCount).toBe(3);
    expect(afterOut.presentTodayEntries).toHaveLength(3);
  });
});

