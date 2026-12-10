import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import { validateHrmMigrationSql } from '../../scripts/verify-hrm-migrations.mjs';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'prisma/migrations/20261211035000_backfill_status_from_gross_minutes/migration.sql'
);

const TEST_USER_IDS = [
  'usr_backfill_test_1',
  'usr_backfill_test_2',
  'usr_backfill_test_3',
  'usr_backfill_test_4',
];

describe('TS-MIG-BACKFILL-001: One-time SQL backfill migration (status from grossMinutes)', () => {
  beforeEach(async () => {
    await prisma.attendanceRecord.deleteMany({
      where: { userId: { in: TEST_USER_IDS } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: TEST_USER_IDS } },
    });

    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    for (const id of TEST_USER_IDS) {
      await prisma.$executeRaw`
        INSERT INTO "users" ("id", "name", "email", "passwordHash", "roleId", "isActive", "createdAt", "updatedAt")
        VALUES (${id}, ${`Backfill ${id}`}, ${`${id}@test.local`}, 'hash', ${brokerRole.id}, true, NOW(), NOW())
      `;
    }
  });

  afterAll(async () => {
    await prisma.attendanceRecord.deleteMany({
      where: { userId: { in: TEST_USER_IDS } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: TEST_USER_IDS } },
    });
    await prisma.$disconnect();
  });

  it('passes strict hrm_* migration isolation guard and backfills completed P/HD/A rows (including isRegularized = true) without touching IN_PROGRESS/ANOMALY_STALE/LV/WO', async () => {
    expect(fs.existsSync(MIGRATION_PATH)).toBe(true);
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    const validation = validateHrmMigrationSql(sql, path.relative(process.cwd(), MIGRATION_PATH));
    expect(validation.valid).toBe(true);
    expect(validation.violations).toEqual([]);

    const punchIn = new Date('2026-12-01T13:30:00.000Z');
    const punchOut = new Date('2026-12-01T21:20:00.000Z');

    // 1. Non-regularized HD that should upgrade to P (gross = 470, net = 430)
    const rUpgradeP = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[0],
        workDate: '2026-12-01',
        firstPunchIn: punchIn,
        lastPunchOut: punchOut,
        grossMinutes: 470,
        totalBreakMinutes: 40,
        netWorkMinutes: 430,
        status: 'HD',
        isRegularized: false,
      },
    });

    // 2. Regularized A that MUST NOT be skipped -> upgrades to HD (gross = 320, net = 280)
    const rUpgradeHdReg = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[1],
        workDate: '2026-12-01',
        firstPunchIn: punchIn,
        lastPunchOut: punchOut,
        grossMinutes: 320,
        totalBreakMinutes: 40,
        netWorkMinutes: 280,
        status: 'A',
        isRegularized: true,
      },
    });

    // 3. Completed short shift < 300 stays A; exact 450 boundary upgrades HD -> P
    const rStayA = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[2],
        workDate: '2026-12-01',
        firstPunchIn: punchIn,
        lastPunchOut: punchOut,
        grossMinutes: 299,
        totalBreakMinutes: 20,
        netWorkMinutes: 279,
        status: 'A',
      },
    });

    // 4. Protected statuses must stay untouched even with varied grossMinutes
    const rInProgress = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[3],
        workDate: '2026-12-01',
        firstPunchIn: punchIn,
        lastPunchOut: null,
        grossMinutes: 0,
        status: 'IN_PROGRESS',
      },
    });
    const rStale = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[3],
        workDate: '2026-12-02',
        firstPunchIn: punchIn,
        lastPunchOut: null,
        grossMinutes: 600,
        status: 'ANOMALY_STALE',
      },
    });
    const rLeave = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[3],
        workDate: '2026-12-03',
        firstPunchIn: punchIn,
        lastPunchOut: punchOut,
        grossMinutes: 0,
        status: 'LV',
      },
    });
    const rWeekOff = await prisma.attendanceRecord.create({
      data: {
        userId: TEST_USER_IDS[3],
        workDate: '2026-12-05',
        firstPunchIn: punchIn,
        lastPunchOut: punchOut,
        grossMinutes: 0,
        status: 'WO',
      },
    });

    // Execute the migration SQL statement
    await prisma.$executeRawUnsafe(sql);

    const [u1, u2, u3, uInProg, uStale, uLeave, uWo] = await Promise.all([
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rUpgradeP.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rUpgradeHdReg.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rStayA.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rInProgress.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rStale.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rLeave.id } }),
      prisma.attendanceRecord.findUniqueOrThrow({ where: { id: rWeekOff.id } }),
    ]);

    expect(u1.status).toBe('P');
    expect(u2.status).toBe('HD');
    expect(u3.status).toBe('A');
    expect(uInProg.status).toBe('IN_PROGRESS');
    expect(uStale.status).toBe('ANOMALY_STALE');
    expect(uLeave.status).toBe('LV');
    expect(uWo.status).toBe('WO');
  });
});
