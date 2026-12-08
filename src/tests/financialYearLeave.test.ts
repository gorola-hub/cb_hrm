import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import {
  calculateMonthlyAccruedPaidLeaves,
  formatFinancialYearLabel,
  getFinancialYearDateRange,
  getISTFinancialYear,
  getISTFinancialYearMonth,
} from '@/lib/dateUtils';
import {
  adjustEmployeeLeaveBalance,
  enumerateWeekdayDetailsByYear,
  getEmployeeLeaveBalances,
  runCarryForwardRollover,
} from '@/service/leaveBalance.service';
import { approveLeaveRequest, getMyLeaves, submitLeaveRequest } from '@/service/leave.service';
import { prisma } from '@/lib/prisma';

describe('Financial Year (April - March) Leave Accrual & Rollover', () => {
  let brokerId: string;
  let adminId: string;
  let originalBrokerDoj: Date | null = null;
  let paidLeaveId: string;

  beforeEach(async () => {
    const broker = await prisma.user.findFirst({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const admin = await prisma.user.findFirst({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    if (!broker || !admin) {
      throw new Error('Seeded broker/admin not found');
    }
    brokerId = broker.id;
    adminId = admin.id;
    originalBrokerDoj = broker.dateOfJoining ?? null;

    const paid = await prisma.leaveTypeConfig.upsert({
      where: { code: 'PAID' },
      update: { isPaid: true, isActive: true, allowCarryForward: false, maxCarryForwardDays: 0 },
      create: {
        code: 'PAID',
        name: 'Paid Leave',
        description: 'Monthly accrued paid leave (+1/month after 3-month probation)',
        defaultAnnualDays: 12,
        allowCarryForward: false,
        maxCarryForwardDays: 0,
        isPaid: true,
        isActive: true,
      },
    });
    paidLeaveId = paid.id;

    await prisma.leaveRequest.deleteMany({ where: { userId: brokerId } });
    await prisma.leaveBalance.deleteMany({ where: { userId: brokerId } });
    await prisma.breakRecord.deleteMany({ where: { attendanceRecord: { userId: brokerId } } });
    await prisma.attendanceRecord.deleteMany({ where: { userId: brokerId } });
  });

  afterAll(async () => {
    if (brokerId) {
      await prisma.leaveRequest.deleteMany({ where: { userId: brokerId } });
      await prisma.leaveBalance.deleteMany({ where: { userId: brokerId } });
      await prisma.user.update({
        where: { id: brokerId },
        data: { dateOfJoining: originalBrokerDoj },
      });
    }
    await prisma.leaveTypeConfig.updateMany({
      where: { code: 'PAID' },
      data: { isActive: true, allowCarryForward: false, maxCarryForwardDays: 0 },
    });
    await prisma.$disconnect();
  });

  it('computes IST Financial Year (Apr-Mar), FY month (1=Apr..12=Mar), range, and label', () => {
    expect(getISTFinancialYear(new Date('2026-04-01T10:00:00.000Z'))).toBe(2026);
    expect(getISTFinancialYearMonth(new Date('2026-04-01T10:00:00.000Z'))).toBe(1);

    expect(getISTFinancialYear(new Date('2026-12-01T10:00:00.000Z'))).toBe(2026);
    expect(getISTFinancialYearMonth(new Date('2026-12-01T10:00:00.000Z'))).toBe(9);

    // Jan-Mar 2027 still belong to FY 2026-27 (fyYear = 2026, fyMonth = 10..12)
    expect(getISTFinancialYear(new Date('2027-01-15T10:00:00.000Z'))).toBe(2026);
    expect(getISTFinancialYearMonth(new Date('2027-01-15T10:00:00.000Z'))).toBe(10);
    expect(getISTFinancialYear(new Date('2027-03-31T10:00:00.000Z'))).toBe(2026);
    expect(getISTFinancialYearMonth(new Date('2027-03-31T10:00:00.000Z'))).toBe(12);

    // Apr 1, 2027 begins FY 2027-28
    expect(getISTFinancialYear(new Date('2027-04-01T10:00:00.000Z'))).toBe(2027);
    expect(getISTFinancialYearMonth(new Date('2027-04-01T10:00:00.000Z'))).toBe(1);

    expect(getFinancialYearDateRange(2026)).toEqual({
      startDate: '2026-04-01',
      endDate: '2027-03-31',
    });
    expect(formatFinancialYearLabel(2026)).toBe('FY 2026–27');
    expect(formatFinancialYearLabel(2099)).toBe('FY 2099–00');
  });

  it('handles IST midnight UTC boundaries cleanly on March 31 / April 1', () => {
    // 2027-03-31T18:29:59.000Z === 2027-03-31 23:59:59 IST -> still FY 2026-27 (month 12)
    const beforeIstMidnight = new Date('2027-03-31T18:29:59.000Z');
    expect(getISTFinancialYear(beforeIstMidnight)).toBe(2026);
    expect(getISTFinancialYearMonth(beforeIstMidnight)).toBe(12);

    // 2027-03-31T18:30:00.000Z === 2027-04-01 00:00:00 IST -> flips to FY 2027-28 (month 1)
    const atIstMidnightApr1 = new Date('2027-03-31T18:30:00.000Z');
    expect(getISTFinancialYear(atIstMidnightApr1)).toBe(2027);
    expect(getISTFinancialYearMonth(atIstMidnightApr1)).toBe(1);
  });

  it('handles Dec 15/16, Jan 15/16, leap-year Feb 29 joining cutoffs & past/future default cutoffs', () => {
    // Joined Dec 15, 2026 (<=15th): wait Dec/Jan/Feb -> starts Mar 2027 (1 day in FY 2026-27)
    const dec15 = new Date('2026-12-15');
    expect(calculateMonthlyAccruedPaidLeaves(dec15, 2026, 11)).toBe(0); // Feb 2027
    expect(calculateMonthlyAccruedPaidLeaves(dec15, 2026, 12)).toBe(1); // Mar 2027

    // Joined Dec 16, 2026 (>15th): wait Jan/Feb/Mar -> starts Apr 1, 2027 (0 in FY 2026-27, 1 in Apr 2027)
    const dec16 = new Date('2026-12-16');
    expect(calculateMonthlyAccruedPaidLeaves(dec16, 2026, 12)).toBe(0);
    expect(calculateMonthlyAccruedPaidLeaves(dec16, 2027, 1)).toBe(1);

    // Joined Jan 15, 2026 (<=15th): wait Jan/Feb/Mar -> starts Apr 1, 2026 (0 in FY 2025-26, 12 full in FY 2026-27)
    const jan15 = new Date('2026-01-15');
    expect(calculateMonthlyAccruedPaidLeaves(jan15, 2025, 12)).toBe(0);
    expect(calculateMonthlyAccruedPaidLeaves(jan15, 2026, 1)).toBe(1);
    expect(calculateMonthlyAccruedPaidLeaves(jan15, 2026, 12)).toBe(12);

    // Leap year Feb 29, 2028 (>15th): excludes Feb -> wait Mar/Apr/May -> starts Jun 1, 2028 (FY 2028-29 month 3)
    const feb29 = new Date('2028-02-29');
    expect(calculateMonthlyAccruedPaidLeaves(feb29, 2027, 12)).toBe(0); // Mar 2028
    expect(calculateMonthlyAccruedPaidLeaves(feb29, 2028, 2)).toBe(0); // May 2028
    expect(calculateMonthlyAccruedPaidLeaves(feb29, 2028, 3)).toBe(1); // Jun 2028

    // Omitted asOfFyMonth defaults: past FY (2025) gets full 12 months; future FY (2027) gets 0 today (Dec 2026)
    const veteran = new Date('2025-01-01');
    expect(calculateMonthlyAccruedPaidLeaves(veteran, 2025)).toBe(12);
    expect(calculateMonthlyAccruedPaidLeaves(veteran, 2027)).toBe(0);
  });

  it('splits weekend-bridging cross-FY ranges accurately across FY 2026-27 and FY 2027-28', () => {
    // 2027-03-31 (Wed) in FY 2026-27; Apr 1 (Thu) & Apr 2 (Fri) in FY 2027-28; Apr 3-4 Sat/Sun excluded
    const map = enumerateWeekdayDetailsByYear('2027-03-31', '2027-04-04');
    expect(map.get(2026)).toEqual({ count: 1, maxMonth: 12 });
    expect(map.get(2027)).toEqual({ count: 2, maxMonth: 1 });
  });

  it('accrues Paid Leave inside FY 2026-27 (Apr 2026 - Mar 2027) cleanly across Jan-Mar 2027', () => {
    // Joined Nov 15, 2026 -> eligible Feb 2027 -> Feb & Mar 2027 count inside FY 2026-27!
    const doj = new Date('2026-11-15');
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2026, 9)).toBe(0); // Dec 2026 (fyM 9)
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2026, 10)).toBe(0); // Jan 2027 (fyM 10)
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2026, 11)).toBe(1); // Feb 2027 (fyM 11)
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2026, 12)).toBe(2); // Mar 2027 (fyM 12)

    // Full year in FY 2027-28 (Apr 2027 - Mar 2028) = 12
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2027, 1)).toBe(1); // Apr 2027
    expect(calculateMonthlyAccruedPaidLeaves(doj, 2027, 12)).toBe(12); // Mar 2028
  });

  it('treats Jan 2027 leaves as part of FY 2026-27 and splits Mar 30 - Apr 2 across FY 2026-27 and FY 2027-28', async () => {
    // Joined 2025-01-01 -> all 12 months eligible in FY 2026-27 and FY 2027-28
    await prisma.user.update({
      where: { id: brokerId },
      data: { dateOfJoining: new Date('2025-01-01') },
    });

    // Submit 2 days in Jan 2027 (2027-01-04..05): belongs to FY 2026-27!
    const janReq = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-01-04',
      endDate: '2027-01-05',
      reason: 'Jan 2027 leave inside FY 2026-27',
    });
    expect(janReq.success).toBe(true);
    if (!janReq.success) return;
    await approveLeaveRequest(janReq.leave.id, adminId);

    const fy2026Snapshot = await getMyLeaves(brokerId, 2026);
    const fy2026Paid = fy2026Snapshot.balances.find((b) => b.leaveType.code === 'PAID');
    expect(fy2026Paid?.usedDays).toBe(2); // Jan 2027 deducted from FY 2026-27!

    // Cross-FY span: 2027-03-30 (Tue), 2027-03-31 (Wed) in FY 2026-27;
    //                2027-04-01 (Thu), 2027-04-02 (Fri) in FY 2027-28 (Apr only = 1 accrued, so 2 days fails!)
    const crossFyFail = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-03-30',
      endDate: '2027-04-02',
      reason: 'Cross FY request needs 2 days in Apr 2027',
    });
    expect(crossFyFail.success).toBe(false);
    if (!crossFyFail.success) {
      expect(crossFyFail.error.code).toBe('LV_INSUFFICIENT_BALANCE');
    }

    // Grant +1 adjustment in FY 2027-28 (1 Apr accrued + 1 adj = 2) -> Cross-FY succeeds and deducts 2 + 2
    await adjustEmployeeLeaveBalance({
      userId: brokerId,
      leaveTypeId: paidLeaveId,
      year: 2027,
      adjustedDays: 1,
      notes: 'Grant +1 adjustment for cross-FY test',
    });

    const crossFyOk = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-03-30',
      endDate: '2027-04-02',
      reason: 'Cross FY approved trip',
    });
    expect(crossFyOk.success).toBe(true);
    if (!crossFyOk.success) return;
    await approveLeaveRequest(crossFyOk.leave.id, adminId);

    const fy2026End = await getEmployeeLeaveBalances(brokerId, 2026, { asOfMonth: 12 });
    const fy2027Apr = await getEmployeeLeaveBalances(brokerId, 2027, { asOfMonth: 1 });
    expect(fy2026End.find((b) => b.leaveType.code === 'PAID')?.usedDays).toBe(4); // 2 Jan + 2 Mar
    expect(fy2027Apr.find((b) => b.leaveType.code === 'PAID')?.usedDays).toBe(2); // 2 Apr
  });

  it('rolls unused FY 2026-27 balance into FY 2027-28 when allowCarryForward=true', async () => {
    // Joined Nov 16, 2026 -> starts Mar 2027 -> 1 accrued in FY 2026-27 (Mar 2027)
    await prisma.user.update({
      where: { id: brokerId },
      data: { dateOfJoining: new Date('2026-11-16') },
    });
    await prisma.leaveTypeConfig.update({
      where: { id: paidLeaveId },
      data: { allowCarryForward: true, maxCarryForwardDays: 5 },
    });

    // Grant +2 adjustment in FY 2026-27 -> total 3 unused in FY 2026-27
    await adjustEmployeeLeaveBalance({
      userId: brokerId,
      leaveTypeId: paidLeaveId,
      year: 2026,
      adjustedDays: 2,
      notes: 'Grant +2 adjustment for carry-forward test',
    });

    await runCarryForwardRollover(2026, 2027, brokerId);

    const fy2027Apr = await getEmployeeLeaveBalances(brokerId, 2027, { asOfMonth: 1 });
    const paid2027 = fy2027Apr.find((b) => b.leaveType.code === 'PAID');
    expect(paid2027?.entitledDays).toBe(1); // Apr 2027 (+1)
    expect(paid2027?.carriedForwardDays).toBe(3); // Unused from FY 2026-27 (1 Mar + 2 adj)
    expect(paid2027?.remainingDays).toBe(4);
  });

  it('subtracts approved Jan-Mar & cross-FY Mar segment from rollover, ignores pending cross-FY leaves, and rejects skipped target FY', async () => {
    // Joined 2025-01-01 -> 12 earned in FY 2026-27
    await prisma.user.update({
      where: { id: brokerId },
      data: { dateOfJoining: new Date('2025-01-01') },
    });
    await prisma.leaveTypeConfig.update({
      where: { id: paidLeaveId },
      data: { allowCarryForward: true, maxCarryForwardDays: 10 },
    });

    // Reject skipping a year (2026 -> 2028)
    const badRoll = await runCarryForwardRollover(2026, 2028, brokerId);
    expect(badRoll.success).toBe(false);
    if (!badRoll.success) {
      expect(badRoll.error.code).toBe('VALIDATION_ERROR');
    }

    // Grant +1 in FY 2027-28 so Apr 2027 cross-FY segment can pass check
    await adjustEmployeeLeaveBalance({
      userId: brokerId,
      leaveTypeId: paidLeaveId,
      year: 2027,
      adjustedDays: 1,
      notes: 'Grant +1 adjustment for cross-FY balance check',
    });

    // 1) APPROVED leave in Feb 2027 (3 weekdays: 2027-02-10..12) -> deducts 3 from FY 2026-27
    const febReq = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-02-10',
      endDate: '2027-02-12',
      reason: 'Feb 2027 leave inside FY 2026-27',
    });
    expect(febReq.success).toBe(true);
    if (febReq.success) await approveLeaveRequest(febReq.leave.id, adminId);

    // 2) APPROVED cross-FY leave (2027-03-30..2027-04-02: 2 in FY26 + 2 in FY27) -> deducts 2 from FY26 & 2 from FY27
    const crossApproved = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-03-30',
      endDate: '2027-04-02',
      reason: 'Cross FY approved',
    });
    expect(crossApproved.success).toBe(true);
    if (crossApproved.success) await approveLeaveRequest(crossApproved.leave.id, adminId);

    // 3) PENDING leave in Mar 2027 (2 days: 2027-03-22..23) -> must NOT reduce FY26 carry-forward
    const pendingMar = await submitLeaveRequest(brokerId, {
      leaveTypeId: paidLeaveId,
      startDate: '2027-03-22',
      endDate: '2027-03-23',
      reason: 'Pending March leave',
    });
    expect(pendingMar.success).toBe(true);

    // Total unused in FY 2026-27 = 12 - (3 Feb + 2 Mar) = 7 carried (capped at 10)
    const rollRes = await runCarryForwardRollover(2026, 2027, brokerId);
    expect(rollRes.success).toBe(true);

    const fy2027 = await getEmployeeLeaveBalances(brokerId, 2027, { asOfMonth: 1 });
    const paid2027 = fy2027.find((b) => b.leaveType.code === 'PAID');
    expect(paid2027?.entitledDays).toBe(1); // Apr 2027
    expect(paid2027?.adjustedDays).toBe(1);
    expect(paid2027?.carriedForwardDays).toBe(7); // 12 - 5 used (pending Mar ignored)
    expect(paid2027?.usedDays).toBe(2); // Apr 1-2 from cross-FY leave
    expect(paid2027?.remainingDays).toBe(7); // (1 + 1 + 7) - 2 = 7
  });
});

