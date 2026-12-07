import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { GET as todayHandler } from '@/app/api/attendance/today/route';
import { POST as punchInHandler } from '@/app/api/attendance/punch-in/route';
import { POST as punchOutHandler } from '@/app/api/attendance/punch-out/route';
import { POST as breakStartHandler } from '@/app/api/attendance/break/start/route';
import { POST as breakEndHandler } from '@/app/api/attendance/break/end/route';
import { GET as monthlyHandler } from '@/app/api/attendance/monthly/route';
import { GET as adminAttendanceHandler } from '@/app/api/admin/attendance/route';
import { getLiveRoster, DisallowedRosterRoleError } from '@/service/adminAttendance.service';
import { getShiftManagementSnapshot, assignEmployeeShift } from '@/service/shift.service';
import { ensureDefaultShiftAssignments } from '@/repository/shift.repository';
import { prisma } from '@/lib/prisma';

let mockUser: { id: string; email: string; role: { code: string; name: string } } | null = null;

vi.mock('@/lib/auth', () => ({
  auth: () => Promise.resolve(mockUser ? { user: mockUser } : null),
}));

describe('Phase 11 Step 11.2: Role Scoping, ADMIN Shift Exclusion & Attendance API Guards', () => {
  const acctId = 'usr_p11_role_acct';
  const ownerId = 'usr_p11_role_owner';
  const dispId = 'usr_p11_role_disp';
  let brokerId = '';
  let adminId = '';
  let createdAcctRole = false;
  let createdOwnerRole = false;
  let createdDispRole = false;

  beforeAll(async () => {
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    brokerId = broker.id;
    adminId = admin.id;

    let acctRole = await prisma.role.findFirst({ where: { code: 'ACCOUNTANT' } });
    if (!acctRole) {
      acctRole = await prisma.role.create({
        data: { id: 'role_p11_acct', code: 'ACCOUNTANT', name: 'Accountant' },
      });
      createdAcctRole = true;
    }

    let ownerRole = await prisma.role.findFirst({ where: { code: 'OWNER' } });
    if (!ownerRole) {
      ownerRole = await prisma.role.create({
        data: { id: 'role_p11_owner', code: 'OWNER', name: 'Owner' },
      });
      createdOwnerRole = true;
    }

    let dispRole = await prisma.role.findFirst({ where: { code: 'DISPATCHER' } });
    if (!dispRole) {
      await prisma.$executeRaw`
        INSERT INTO "roles" ("id", "code", "name", "createdAt", "updatedAt")
        VALUES ('role_p11_disp', 'DISPATCHER', 'Dispatcher', NOW(), NOW())
        ON CONFLICT ("code") DO NOTHING
      `;
      dispRole = await prisma.role.findFirstOrThrow({ where: { code: 'DISPATCHER' } });
      createdDispRole = true;
    }

    await prisma.$executeRaw`
      INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
      VALUES
        (${acctId}, 'P11 Accountant', 'acct.p11.role@capitalbridgelogistics.com', 'hash', ${acctRole.id}, true, NOW(), NOW()),
        (${ownerId}, 'P11 Owner', 'owner.p11.role@capitalbridgelogistics.com', 'hash', ${ownerRole.id}, true, NOW(), NOW()),
        (${dispId}, 'P11 Dispatcher', 'disp.p11.role@capitalbridgelogistics.com', 'hash', ${dispRole.id}, true, NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING
    `;
  });

  afterAll(async () => {
    await prisma.employeeShift.deleteMany({
      where: { userId: { in: [acctId, ownerId, dispId, adminId] } },
    });
    await prisma.$executeRaw`
      DELETE FROM "users" WHERE "id" IN (${acctId}, ${ownerId}, ${dispId})
    `;
    if (createdAcctRole) await prisma.role.deleteMany({ where: { id: 'role_p11_acct' } });
    if (createdOwnerRole) await prisma.role.deleteMany({ where: { id: 'role_p11_owner' } });
    if (createdDispRole) await prisma.role.deleteMany({ where: { id: 'role_p11_disp' } });
    await prisma.$disconnect();
  });

  it('TS-ROLE-001: rejects ADMIN and OWNER on all personal attendance endpoints with 403 ATT_ROLE_NOT_ELIGIBLE', async () => {
    for (const role of [
      { id: adminId, email: 'admin@capitalbridgelogistics.com', code: 'ADMIN', name: 'Admin' },
      { id: ownerId, email: 'owner.p11.role@capitalbridgelogistics.com', code: 'OWNER', name: 'Owner' },
    ]) {
      mockUser = { id: role.id, email: role.email, role: { code: role.code, name: role.name } };

      const responses = await Promise.all([
        todayHandler(),
        punchInHandler(new Request('http://localhost:3001/api/attendance/punch-in', { method: 'POST' })),
        punchOutHandler(new Request('http://localhost:3001/api/attendance/punch-out', { method: 'POST' })),
        breakStartHandler(new Request('http://localhost:3001/api/attendance/break/start', { method: 'POST' })),
        breakEndHandler(new Request('http://localhost:3001/api/attendance/break/end', { method: 'POST' })),
        monthlyHandler(new Request('http://localhost:3001/api/attendance/monthly?month=2026-12')),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(403);
        const json = await res.json();
        expect(json.success).toBe(false);
        expect(json.error.code).toBe('ATT_ROLE_NOT_ELIGIBLE');
      }
    }

    // ACCOUNTANT is allowed to access personal attendance endpoints
    mockUser = {
      id: acctId,
      email: 'acct.p11.role@capitalbridgelogistics.com',
      role: { code: 'ACCOUNTANT', name: 'Accountant' },
    };
    const acctToday = await todayHandler();
    expect(acctToday.status).toBe(200);
    const acctMonthly = await monthlyHandler(
      new Request('http://localhost:3001/api/attendance/monthly?month=2026-12')
    );
    expect(acctMonthly.status).toBe(200);
  });

  it('TS-ROLE-002: excludes ADMIN from shift assignments and auto-defaults SHIFT_1830 strictly to BROKER', async () => {
    const shift1830 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1830' } });

    // Seed stale shift row on ADMIN to ensure cleanup removes it
    await prisma.employeeShift.deleteMany({ where: { userId: { in: [adminId, acctId] } } });
    await prisma.employeeShift.create({
      data: {
        userId: adminId,
        shiftId: shift1830.id,
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      },
    });

    await ensureDefaultShiftAssignments();

    const adminShifts = await prisma.employeeShift.findMany({ where: { userId: adminId } });
    const acctShifts = await prisma.employeeShift.findMany({ where: { userId: acctId } });
    const brokerShifts = await prisma.employeeShift.findMany({ where: { userId: brokerId } });

    expect(adminShifts).toHaveLength(0);
    expect(acctShifts).toHaveLength(0);
    expect(brokerShifts.length).toBeGreaterThanOrEqual(1);

    const snapshot = await getShiftManagementSnapshot();
    const empIds = snapshot.employees.map((e) => e.id);
    expect(empIds).toContain(brokerId);
    expect(empIds).toContain(acctId);
    expect(empIds).not.toContain(adminId);
    expect(empIds).not.toContain(ownerId);
    expect(empIds).not.toContain(dispId);

    const manualAdminAssign = await assignEmployeeShift({
      userId: adminId,
      shiftId: shift1830.id,
      effectiveFrom: '2026-12-01',
    });
    expect(manualAdminAssign.success).toBe(false);
    if (!manualAdminAssign.success) {
      expect(manualAdminAssign.error.status).toBe(403);
    }
  });

  it('TS-ROLE-003: limits roster roles strictly to BROKER and ACCOUNTANT and rejects DISPATCHER/ADMIN/OWNER', async () => {
    const rosterRes = await getLiveRoster({ date: '2026-12-07' });
    const metaCodes = rosterRes.filtersMeta.roles.map((r) => r.code.toUpperCase());
    expect(metaCodes.sort()).toEqual(['ACCOUNTANT', 'BROKER']);
    expect(rosterRes.roster.every((r) => r.user.role.code === 'BROKER')).toBe(true);

    await expect(getLiveRoster({ date: '2026-12-07', roleCode: 'DISPATCHER' })).rejects.toThrow(
      DisallowedRosterRoleError
    );
    await expect(getLiveRoster({ date: '2026-12-07', roleCodes: ['OPERATIONS'] })).rejects.toThrow(
      DisallowedRosterRoleError
    );

    mockUser = {
      id: adminId,
      email: 'admin@capitalbridgelogistics.com',
      role: { code: 'ADMIN', name: 'Admin' },
    };
    const dispApiRes = await adminAttendanceHandler(
      new Request('http://localhost:3001/api/admin/attendance?date=2026-12-07&roleCodes=DISPATCHER')
    );
    expect(dispApiRes.status).toBe(400);
  });
});
