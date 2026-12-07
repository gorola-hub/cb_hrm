import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import {
  listShifts,
  createShift,
  updateShift,
  deleteShift,
  assignEmployeeShift,
  listEmployeeShiftAssignments,
  getShiftManagementSnapshot,
  updateEmployeeShiftAssignment,
  deleteEmployeeShiftAssignment,
} from '@/service/shift.service';
import { getUserActiveShift } from '@/repository/attendance.repository';
import { prisma } from '@/lib/prisma';

describe('Phase 9: Shift Master & Employee Shift Assignment (FR-ADM-005)', () => {
  let brokerId: string;
  let shift1900Id: string;
  const createdShiftCodes: string[] = [];

  async function resetBrokerShiftToDefault() {
    if (!brokerId) return;
    await prisma.employeeShift.deleteMany({ where: { userId: brokerId } });
    if (shift1900Id) {
      await prisma.employeeShift.create({
        data: {
          userId: brokerId,
          shiftId: shift1900Id,
          effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        },
      });
    }
  }

  async function cleanupCreatedShifts() {
    if (createdShiftCodes.length > 0) {
      await prisma.employeeShift.deleteMany({
        where: { shift: { code: { in: createdShiftCodes } } },
      });
      await prisma.shift.deleteMany({
        where: { code: { in: createdShiftCodes } },
      });
    }
  }

  beforeEach(async () => {
    const broker = await prisma.user.findFirst({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const shift1900 = await prisma.shift.findUnique({ where: { code: 'SHIFT_1900' } });
    if (!broker || !shift1900) throw new Error('Seeded broker or SHIFT_1900 not found');

    brokerId = broker.id;
    shift1900Id = shift1900.id;

    await cleanupCreatedShifts();
    await prisma.employeeShift.deleteMany({ where: { userId: brokerId } });
  });

  afterAll(async () => {
    await cleanupCreatedShifts();
    await resetBrokerShiftToDefault();
    await prisma.$disconnect();
  });

  it('lists all seeded master shifts with active assignment counts', async () => {
    const shifts = await listShifts();
    expect(shifts.length).toBeGreaterThanOrEqual(6);
    expect(shifts.some((s) => s.code === 'SHIFT_1900')).toBe(true);
  });

  it('creates custom shift (uppercase normalized), validates time/duration, rejects duplicate, and updates fields', async () => {
    createdShiftCodes.push('SHIFT_2000');

    const created = await createShift({
      code: 'shift_2000',
      displayName: '20:00 - 04:30 IST',
      startTime: '20:00',
      durationMins: 510,
      graceMinutes: 15,
    });
    expect(created.success).toBe(true);
    if (!created.success) return;
    expect(created.shift.code).toBe('SHIFT_2000');
    expect(created.shift.startTime).toBe('20:00');

    // Duplicate code -> 409 SHIFT_DUPLICATE
    const dup = await createShift({
      code: 'SHIFT_2000',
      displayName: 'Duplicate',
      startTime: '20:00',
      durationMins: 510,
      graceMinutes: 15,
    });
    expect(dup.success).toBe(false);
    if (!dup.success) {
      expect(dup.error.code).toBe('SHIFT_DUPLICATE');
    }

    // Invalid HH:mm -> 400 VALIDATION_ERROR
    const badTime = await createShift({
      code: 'SHIFT_BAD',
      displayName: 'Bad',
      startTime: '25:99',
      durationMins: 510,
      graceMinutes: 15,
    });
    expect(badTime.success).toBe(false);

    // Update shift grace period & active flag
    const updated = await updateShift(created.shift.id, {
      graceMinutes: 20,
      isActive: false,
    });
    expect(updated.success).toBe(true);
    if (updated.success) {
      expect(updated.shift.graceMinutes).toBe(20);
      expect(updated.shift.isActive).toBe(false);
    }
  });

  it('assigns shift, rejects inactive shifts & invalid date range, and prevents overlapping assignments', async () => {
    createdShiftCodes.push('SHIFT_INACTIVE_TEST');

    const inactive = await createShift({
      code: 'SHIFT_INACTIVE_TEST',
      displayName: 'Inactive Shift',
      startTime: '10:00',
      durationMins: 480,
      graceMinutes: 10,
      isActive: false,
    });
    expect(inactive.success).toBe(true);
    if (!inactive.success) return;

    // Inactive shift rejected
    const inactiveAssign = await assignEmployeeShift({
      userId: brokerId,
      shiftId: inactive.shift.id,
      effectiveFrom: '2026-11-01',
    });
    expect(inactiveAssign.success).toBe(false);
    if (!inactiveAssign.success) {
      expect(inactiveAssign.error.code).toBe('SHIFT_INACTIVE');
    }

    // effectiveTo < effectiveFrom rejected
    const badRange = await assignEmployeeShift({
      userId: brokerId,
      shiftId: shift1900Id,
      effectiveFrom: '2026-11-15',
      effectiveTo: '2026-11-10',
    });
    expect(badRange.success).toBe(false);

    // Bounded assignment Nov 1 - Nov 30
    const first = await assignEmployeeShift({
      userId: brokerId,
      shiftId: shift1900Id,
      effectiveFrom: '2026-11-01',
      effectiveTo: '2026-11-30',
      autoClosePrevious: false,
    });
    expect(first.success).toBe(true);

    // Overlapping assignment Nov 15 - Dec 15 with autoClosePrevious = false -> 409 SHIFT_OVERLAPPING_ASSIGNMENT
    const shift1800 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1800' } });
    const overlap = await assignEmployeeShift({
      userId: brokerId,
      shiftId: shift1800.id,
      effectiveFrom: '2026-11-15',
      effectiveTo: '2026-12-15',
      autoClosePrevious: false,
    });
    expect(overlap.success).toBe(false);
    if (!overlap.success) {
      expect(overlap.error.code).toBe('SHIFT_OVERLAPPING_ASSIGNMENT');
    }
  });

  it('auto-closes prior open-ended assignment on reassignment and resolves active shift by effective date', async () => {
    const shift1800 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1800' } });

    // Initial open-ended assignment starting 2026-01-01
    const first = await assignEmployeeShift({
      userId: brokerId,
      shiftId: shift1900Id,
      effectiveFrom: '2026-01-01',
      autoClosePrevious: true,
    });
    expect(first.success).toBe(true);
    if (!first.success) return;

    // Reassign to SHIFT_1800 starting 2026-12-01 (in the future relative to 2026-11-26!)
    const second = await assignEmployeeShift({
      userId: brokerId,
      shiftId: shift1800.id,
      effectiveFrom: '2026-12-01',
      autoClosePrevious: true,
    });
    expect(second.success).toBe(true);
    if (!second.success) return;

    // Prior assignment now has effectiveTo set right before new effectiveFrom
    const assignments = await listEmployeeShiftAssignments({ userId: brokerId });
    const prev = assignments.find((a) => a.id === first.assignment.id);
    expect(prev?.effectiveTo).not.toBeNull();

    // Active shift on 2026-11-26 is still SHIFT_1900 (future Dec 1 assignment not yet active!)
    const activeNov = await getUserActiveShift(brokerId, new Date('2026-11-26T13:30:00.000Z'));
    expect(activeNov?.code).toBe('SHIFT_1900');

    // Active shift on 2026-12-05 is SHIFT_1800
    const activeDec = await getUserActiveShift(brokerId, new Date('2026-12-05T13:30:00.000Z'));
    expect(activeDec?.code).toBe('SHIFT_1800');

    // Update & delete assignment helpers work
    const patched = await updateEmployeeShiftAssignment(second.assignment.id, {
      effectiveTo: '2026-12-31',
    });
    expect(patched.success).toBe(true);

    const deleted = await deleteEmployeeShiftAssignment(second.assignment.id);
    expect(deleted.success).toBe(true);
  });

  it('safely deletes unused shifts, blocks SHIFT_IN_USE when referenced, and seeds 9-hour (540m) master shifts', async () => {
    createdShiftCodes.push('SHIFT_DEL_TEST');

    const missing = await deleteShift('non_existent_shift_id');
    expect(missing.success).toBe(false);
    if (!missing.success) {
      expect(missing.error.code).toBe('SHIFT_NOT_FOUND');
    }

    const created = await createShift({
      code: 'SHIFT_DEL_TEST',
      displayName: '19:00 - 04:00 IST',
      startTime: '19:00',
      durationMins: 540,
      graceMinutes: 15,
    });
    expect(created.success).toBe(true);
    if (!created.success) return;

    const assigned = await assignEmployeeShift({
      userId: brokerId,
      shiftId: created.shift.id,
      effectiveFrom: '2026-12-01',
    });
    expect(assigned.success).toBe(true);
    if (!assigned.success) return;

    // Cannot delete while assigned
    const blocked = await deleteShift(created.shift.id);
    expect(blocked.success).toBe(false);
    if (!blocked.success) {
      expect(blocked.error.code).toBe('SHIFT_IN_USE');
    }

    // Remove assignment -> now safe to delete
    await deleteEmployeeShiftAssignment(assigned.assignment.id);
    const removed = await deleteShift(created.shift.id);
    expect(removed.success).toBe(true);

    // Seed file uses 9-hour (540m) shift definitions
    const seedContent = fs.readFileSync(path.join(process.cwd(), 'prisma/seed.ts'), 'utf8');
    expect(seedContent).toContain("displayName: '17:00 - 02:00 IST'");
    expect(seedContent).toContain("displayName: '19:00 - 04:00 IST'");
    expect(seedContent).toContain("displayName: '19:30 - 04:30 IST'");
    expect(seedContent).not.toContain('durationMins: 510');
  });

  it('auto-materializes real SHIFT_1830 rows for unassigned active employees without duplicates under concurrent loads and supports reassignment', async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });

    // Clear assignments for both admin and broker so neither has an explicit row yet
    await prisma.employeeShift.deleteMany({
      where: { userId: { in: [admin.id, brokerId] } },
    });

    try {
      const shiftsBefore = await listShifts();
      const shift1830 = shiftsBefore.find((s) => s.code === 'SHIFT_1830');
      expect(shift1830).toBeDefined();

      // Simulate concurrent page mount (/api/admin/shifts + /api/admin/shift-assignments)
      const [shifts, snapshot] = await Promise.all([
        listShifts(),
        getShiftManagementSnapshot(),
      ]);

      const shift1830After = shifts.find((s) => s.code === 'SHIFT_1830');
      expect(shift1830After).toBeDefined();
      expect(shift1830After?._count.employeeShifts).toBeGreaterThanOrEqual(1);

      // ADMIN is excluded from shift assignments; BROKER receives auto-default SHIFT_1830
      const adminRows = snapshot.assignments.filter((a) => a.user.id === admin.id);
      const brokerRows = snapshot.assignments.filter((a) => a.user.id === brokerId);
      expect(adminRows).toHaveLength(0);
      expect(brokerRows).toHaveLength(1);
      expect(brokerRows[0].shift.code).toBe('SHIFT_1830');
      expect(brokerRows[0].effectiveTo).toBeNull();

      // Admin manually moves broker from default SHIFT_1830 to SHIFT_1730
      const shift1730 = shifts.find((s) => s.code === 'SHIFT_1730');
      expect(shift1730).toBeDefined();
      const reassigned = await assignEmployeeShift({
        userId: brokerId,
        shiftId: shift1730!.id,
        effectiveFrom: '2026-12-01',
        autoClosePrevious: true,
      });
      expect(reassigned.success).toBe(true);

      const refreshed = await getShiftManagementSnapshot();
      const activeShift1830 = refreshed.shifts.find((s) => s.code === 'SHIFT_1830');
      const activeShift1730 = refreshed.shifts.find((s) => s.code === 'SHIFT_1730');
      expect(activeShift1730?._count.employeeShifts).toBeGreaterThanOrEqual(1);
      expect(activeShift1830?._count.employeeShifts).toBe(
        (shift1830After?._count.employeeShifts ?? 0) - 1
      );
    } finally {
      await prisma.employeeShift.deleteMany({ where: { userId: admin.id } });
    }
  });

  it('restricts auto-default SHIFT_1830 to BROKER only, keeps ACCOUNTANT in dropdown & manual assign, and excludes/blocks ADMIN and OWNER', async () => {
    const shift1730 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1730' } });
    const shift1830 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1830' } });
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });

    let acctRole = await prisma.role.findFirst({ where: { code: 'ACCOUNTANT' } });
    let createdAcctRole = false;
    if (!acctRole) {
      acctRole = await prisma.role.create({
        data: { id: 'role_shf_test_acct', code: 'ACCOUNTANT', name: 'Accountant' },
      });
      createdAcctRole = true;
    }

    let ownerRole = await prisma.role.findFirst({ where: { code: 'OWNER' } });
    let createdOwnerRole = false;
    if (!ownerRole) {
      ownerRole = await prisma.role.create({
        data: { id: 'role_shf_test_owner', code: 'OWNER', name: 'Owner' },
      });
      createdOwnerRole = true;
    }

    const acctUserId = 'usr_shf_test_acct';
    const ownerUserId = 'usr_shf_test_owner';

    await prisma.$executeRaw`
      INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
      VALUES
        (${acctUserId}, 'Shift Test Accountant', 'acct.shf.test@capitalbridgelogistics.com', 'hash', ${acctRole.id}, true, NOW(), NOW()),
        (${ownerUserId}, 'Shift Test Owner', 'owner.shf.test@capitalbridgelogistics.com', 'hash', ${ownerRole.id}, true, NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING
    `;

    try {
      await prisma.employeeShift.deleteMany({
        where: { userId: { in: [admin.id, brokerId, acctUserId, ownerUserId] } },
      });

      // Seed legacy baseline default rows for ACCOUNTANT and OWNER to verify auto-cleanup
      await prisma.employeeShift.createMany({
        data: [
          {
            userId: acctUserId,
            shiftId: shift1830.id,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            effectiveTo: null,
          },
          {
            userId: ownerUserId,
            shiftId: shift1830.id,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            effectiveTo: null,
          },
        ],
      });

      const snapshot = await getShiftManagementSnapshot();

      // Auto-default applies strictly to BROKER, NOT ACCOUNTANT, ADMIN, or OWNER
      const adminRows = snapshot.assignments.filter((a) => a.user.id === admin.id);
      const brokerRows = snapshot.assignments.filter((a) => a.user.id === brokerId);
      const acctRows = snapshot.assignments.filter((a) => a.user.id === acctUserId);
      const ownerRows = snapshot.assignments.filter((a) => a.user.id === ownerUserId);

      expect(adminRows).toHaveLength(0);
      expect(brokerRows).toHaveLength(1);
      expect(brokerRows[0].shift.code).toBe('SHIFT_1830');
      expect(acctRows).toHaveLength(0);
      expect(ownerRows).toHaveLength(0);

      // Assign Shift dropdown keeps BROKER and ACCOUNTANT, while removing ADMIN and OWNER
      const employeeIds = snapshot.employees.map((e) => e.id);
      expect(employeeIds).toContain(brokerId);
      expect(employeeIds).toContain(acctUserId);
      expect(employeeIds).not.toContain(admin.id);
      expect(employeeIds).not.toContain(ownerUserId);

      // Unassigned ACCOUNTANT & OWNER resolve to null (no automatic SHIFT_1830 fallback)
      expect(await getUserActiveShift(acctUserId)).toBeNull();
      expect(await getUserActiveShift(ownerUserId)).toBeNull();

      // Backend blocks manual shift assignment to OWNER (403)
      const ownerAssign = await assignEmployeeShift({
        userId: ownerUserId,
        shiftId: shift1730.id,
        effectiveFrom: '2026-12-01',
      });
      expect(ownerAssign.success).toBe(false);
      if (!ownerAssign.success) {
        expect(ownerAssign.error.status).toBe(403);
      }

      // Admin CAN manually assign a shift to ACCOUNTANT, and getUserActiveShift honors it
      const acctAssign = await assignEmployeeShift({
        userId: acctUserId,
        shiftId: shift1730.id,
        effectiveFrom: '2026-01-01',
      });
      expect(acctAssign.success).toBe(true);
      const resolvedAcctShift = await getUserActiveShift(
        acctUserId,
        new Date('2026-12-01T13:00:00.000Z')
      );
      expect(resolvedAcctShift?.code).toBe('SHIFT_1730');
    } finally {
      await prisma.employeeShift.deleteMany({
        where: { userId: { in: [admin.id, acctUserId, ownerUserId] } },
      });
      await prisma.$executeRaw`
        DELETE FROM "users" WHERE "id" IN (${acctUserId}, ${ownerUserId})
      `;
      if (createdAcctRole) {
        await prisma.role.deleteMany({ where: { id: 'role_shf_test_acct' } });
      }
      if (createdOwnerRole) {
        await prisma.role.deleteMany({ where: { id: 'role_shf_test_owner' } });
      }
    }
  });
});

