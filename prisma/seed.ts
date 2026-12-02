import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_EFFECTIVE_FROM,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
  EXCLUDED_SHIFT_ASSIGNMENT_ROLES,
} from '../src/lib/constants';

const prisma = new PrismaClient();

const MASTER_LEAVE_TYPES = [
  {
    code: 'PAID',
    name: 'Paid Leave',
    description: 'Monthly accrued paid leave (+1/month after 3-month probation)',
    defaultAnnualDays: 12,
    allowCarryForward: false,
    maxCarryForwardDays: 0,
    isPaid: true,
    isActive: true,
  },
];

const MASTER_SHIFTS: Array<{
  code: string;
  displayName: string;
  startTime: string;
  durationMins: number;
  graceMinutes: number;
}> = [
  {
    code: 'SHIFT_1700',
    displayName: '17:00 - 02:00 IST',
    startTime: '17:00',
    durationMins: 540,
    graceMinutes: 15,
  },
  {
    code: 'SHIFT_1730',
    displayName: '17:30 - 02:30 IST',
    startTime: '17:30',
    durationMins: 540,
    graceMinutes: 15,
  },
  {
    code: 'SHIFT_1800',
    displayName: '18:00 - 03:00 IST',
    startTime: '18:00',
    durationMins: 540,
    graceMinutes: 15,
  },
  {
    code: 'SHIFT_1830',
    displayName: '18:30 - 03:30 IST',
    startTime: '18:30',
    durationMins: 540,
    graceMinutes: 15,
  },
  {
    code: 'SHIFT_1900',
    displayName: '19:00 - 04:00 IST',
    startTime: '19:00',
    durationMins: 540,
    graceMinutes: 15,
  },
  {
    code: 'SHIFT_1930',
    displayName: '19:30 - 04:30 IST',
    startTime: '19:30',
    durationMins: 540,
    graceMinutes: 15,
  },
];

async function main() {
  console.log('🌱 Starting Capital Bridge HRM Database Seeding...');

  // 1. Seed or Upsert Master Shifts
  for (const shift of MASTER_SHIFTS) {
    const record = await prisma.shift.upsert({
      where: { code: shift.code },
      update: {
        displayName: shift.displayName,
        startTime: shift.startTime,
        durationMins: shift.durationMins,
        graceMinutes: shift.graceMinutes,
        isActive: true,
      },
      create: {
        code: shift.code,
        displayName: shift.displayName,
        startTime: shift.startTime,
        durationMins: shift.durationMins,
        graceMinutes: shift.graceMinutes,
        isActive: true,
      },
    });
    console.log(`  ✓ Shift seeded: ${record.code} (${record.displayName})`);
  }

  // 1b. Seed or Upsert Master Leave Types
  const seededLeaveTypes = [];
  for (const lt of MASTER_LEAVE_TYPES) {
    const leaveType = await prisma.leaveTypeConfig.upsert({
      where: { code: lt.code },
      update: {
        name: lt.name,
        description: lt.description,
      },
      create: lt,
    });
    seededLeaveTypes.push(leaveType);
    console.log(`  ✓ Leave type seeded: ${leaveType.code} (${leaveType.defaultAnnualDays}d)`);
  }

  // 1c. Remove untouched legacy default leave types (CASUAL, SICK, PRIVILEGED) if no requests reference them
  const legacyTypes = await prisma.leaveTypeConfig.findMany({
    where: { code: { in: ['CASUAL', 'SICK', 'PRIVILEGED'] } },
    include: { _count: { select: { leaveRequests: true } } },
  });
  for (const legacy of legacyTypes) {
    if (legacy._count.leaveRequests === 0) {
      await prisma.leaveBalance.deleteMany({ where: { leaveTypeId: legacy.id } });
      await prisma.leaveTypeConfig.delete({ where: { id: legacy.id } });
      console.log(`  ✓ Removed unused legacy leave type: ${legacy.code}`);
    }
  }

  // 2–4. Development / CI Fallback Roles, Users & Sample Shift Assignment
  // Never insert dev accounts or mutate CRM users/roles in production (NFR-REL-001).
  if (process.env.NODE_ENV !== 'production') {
    let adminRole = await prisma.role.findFirst({ where: { code: 'ADMIN' } });
    if (!adminRole) {
      adminRole = await prisma.role.create({
        data: {
          id: 'role_admin_default',
          code: 'ADMIN',
          name: 'Admin',
        },
      });
      console.log('  ✓ Seeded fallback ADMIN role.');
    }

    let brokerRole = await prisma.role.findFirst({ where: { code: 'BROKER' } });
    if (!brokerRole) {
      brokerRole = await prisma.role.create({
        data: {
          id: 'role_broker_default',
          code: 'BROKER',
          name: 'Broker',
        },
      });
      console.log('  ✓ Seeded fallback BROKER role.');
    }

    // 3. Ensure Local Development Accounts exist for ease of login
    const adminEmail = 'admin@capitalbridgelogistics.com';
    const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash('Admin123!', 10);
      await prisma.$executeRaw`
        INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "dateOfJoining", "isActive", "createdAt", "updatedAt")
        VALUES ('user_admin_dev', 'System Administrator', ${adminEmail}, ${passwordHash}, ${adminRole.id}, '2025-01-01'::timestamp, true, NOW(), NOW())
        ON CONFLICT ("email") DO NOTHING
      `;
      console.log(`  ✓ Created development user: ${adminEmail}`);
    } else if (!existingAdmin.dateOfJoining) {
      await prisma.$executeRaw`
        UPDATE "users" SET "dateOfJoining" = '2025-01-01'::timestamp WHERE "id" = ${existingAdmin.id} AND "dateOfJoining" IS NULL
      `;
    }

    const brokerEmail = 'broker@capitalbridgelogistics.com';
    const existingBroker = await prisma.user.findUnique({ where: { email: brokerEmail } });
    let brokerUserId = existingBroker?.id;
    if (!existingBroker) {
      const passwordHash = await bcrypt.hash('Broker123!', 10);
      brokerUserId = 'user_broker_dev';
      await prisma.$executeRaw`
        INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "empId", "alias", "dateOfJoining", "createdAt", "updatedAt")
        VALUES (${brokerUserId}, 'Test Broker', ${brokerEmail}, ${passwordHash}, ${brokerRole.id}, true, 'EMP001', 'BrokerOne', '2025-01-01'::timestamp, NOW(), NOW())
        ON CONFLICT ("email") DO NOTHING
      `;
      console.log(`  ✓ Created development user: ${brokerEmail}`);
    } else if (!existingBroker.dateOfJoining) {
      await prisma.$executeRaw`
        UPDATE "users" SET "dateOfJoining" = '2025-01-01'::timestamp WHERE "id" = ${existingBroker.id} AND "dateOfJoining" IS NULL
      `;
    }

    // 4. Assign Default Shift (SHIFT_1900) to Test Broker if not already assigned
    const shift1900 = await prisma.shift.findUnique({ where: { code: 'SHIFT_1900' } });
    if (brokerUserId && shift1900) {
      const existingAssignment = await prisma.employeeShift.findFirst({
        where: { userId: brokerUserId },
      });
      if (!existingAssignment) {
        await prisma.employeeShift.create({
          data: {
            userId: brokerUserId,
            shiftId: shift1900.id,
            effectiveFrom: new Date('2026-01-01'),
          },
        });
        console.log(`  ✓ Assigned SHIFT_1900 to development broker (${brokerEmail})`);
      }
    }
  } else {
    console.log('  ℹ Production mode: skipping fallback CRM role/dev user seeding.');
  }

  // 4b. Clean excluded OWNER rows & legacy baseline defaults on non-eligible roles,
  // and assign default SHIFT_1830 strictly to unassigned active BROKER and ADMIN users
  await prisma.employeeShift.deleteMany({
    where: {
      user: {
        role: { code: { in: [...EXCLUDED_SHIFT_ASSIGNMENT_ROLES] } },
      },
    },
  });

  const defaultShift = await prisma.shift.findFirst({
    where: { code: DEFAULT_SHIFT_CODE, isActive: true },
    select: { id: true, code: true },
  });
  if (defaultShift) {
    await prisma.employeeShift.deleteMany({
      where: {
        shiftId: defaultShift.id,
        effectiveFrom: DEFAULT_SHIFT_EFFECTIVE_FROM,
        effectiveTo: null,
        user: {
          role: { code: { notIn: [...DEFAULT_SHIFT_ELIGIBLE_ROLES] } },
        },
      },
    });

    const unassignedActiveUsers = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { code: { in: [...DEFAULT_SHIFT_ELIGIBLE_ROLES] } },
        employeeShifts: { none: {} },
      },
      select: { id: true },
    });
    if (unassignedActiveUsers.length > 0) {
      await prisma.employeeShift.createMany({
        data: unassignedActiveUsers.map((u) => ({
          userId: u.id,
          shiftId: defaultShift.id,
          effectiveFrom: DEFAULT_SHIFT_EFFECTIVE_FROM,
          effectiveTo: null,
        })),
      });
      console.log(
        `  ✓ Assigned default ${defaultShift.code} to ${unassignedActiveUsers.length} unassigned BROKER/ADMIN user(s).`
      );
    }
  }

  // 5. Ensure baseline current Financial Year (Apr-Mar in IST) leave balances for active users without overwriting custom quotas
  const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    new Date()
  );
  const istCalYear = parseInt(istToday.slice(0, 4), 10);
  const istCalMonth = parseInt(istToday.slice(5, 7), 10);
  const currentYear = istCalMonth >= 4 ? istCalYear : istCalYear - 1;
  const activeUsers = await prisma.user.findMany({ where: { isActive: true }, select: { id: true } });
  for (const u of activeUsers) {
    for (const lt of seededLeaveTypes) {
      await prisma.leaveBalance.upsert({
        where: {
          userId_leaveTypeId_year: {
            userId: u.id,
            leaveTypeId: lt.id,
            year: currentYear,
          },
        },
        update: {},
        create: {
          userId: u.id,
          leaveTypeId: lt.id,
          year: currentYear,
          entitledDays: 0,
          carriedForwardDays: 0,
          adjustedDays: 0,
        },
      });
    }
  }
  console.log(`  ✓ Provisioned baseline ${currentYear} leave balances for ${activeUsers.length} active user(s).`);

  console.log('✅ HRM Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

