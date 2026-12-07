import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';

const { authMock, headersMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  headersMock: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: authMock,
}));

vi.mock('next/headers', () => ({
  headers: headersMock,
}));

import { regularizeAttendance, getAuditLogsLedger } from '@/service/adminAttendance.service';
import { GET as auditLogsRouteGet } from '@/app/api/admin/audit-logs/route';
import { POST as approveBreakRoutePost } from '@/app/api/admin/break-regularizations/[id]/approve/route';
import { POST as breakRegSubmitPost } from '@/app/api/break-regularizations/route';

describe('Phase 12 Step 12.3: Read-Only Field-Level Audit Ledger & Backend Security Gates', () => {
  let adminId = '';
  let brokerId = '';
  let shift1900Id = '';

  async function cleanup() {
    if (brokerId) {
      await prisma.breakRegularizationRequest.deleteMany({ where: { userId: brokerId } });
      await prisma.regularizationRequest.deleteMany({ where: { userId: brokerId } });
      await prisma.attendanceAuditLog.deleteMany({
        where: { attendanceRecord: { userId: brokerId } },
      });
      await prisma.breakRecord.deleteMany({
        where: { attendanceRecord: { userId: brokerId } },
      });
      await prisma.attendanceRecord.deleteMany({ where: { userId: brokerId } });
    }
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '127.0.0.1' }));

    const admin = await prisma.user.findFirstOrThrow({ where: { role: { code: 'ADMIN' } } });
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const shift1900 = await prisma.shift.findUniqueOrThrow({ where: { code: 'SHIFT_1900' } });

    adminId = admin.id;
    brokerId = broker.id;
    shift1900Id = shift1900.id;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('writes one immutable hrm_attendance_audit_logs row per changed field with actor, role, original value, and new value', async () => {
    const rec = await prisma.attendanceRecord.create({
      data: {
        userId: brokerId,
        shiftId: shift1900Id,
        workDate: '2026-12-02',
        firstPunchIn: new Date('2026-12-02T20:00:00+05:30'),
        lastPunchOut: new Date('2026-12-03T02:00:00+05:30'),
        grossMinutes: 360,
        totalBreakMinutes: 0,
        netWorkMinutes: 360,
        status: 'HD',
      },
    });

    const res = await regularizeAttendance(adminId, {
      attendanceRecordId: rec.id,
      firstPunchIn: '2026-12-02T19:00:00+05:30',
      lastPunchOut: '2026-12-03T04:00:00+05:30',
      breaks: [
        {
          breakStart: '2026-12-02T22:00:00+05:30',
          breakEnd: '2026-12-02T22:15:00+05:30',
        },
      ],
      reason: 'Verified biometric logs for full shift + tea break',
    });
    expect(res.success).toBe(true);

    const ledger = await getAuditLogsLedger({ employeeId: brokerId });
    expect(ledger.length).toBeGreaterThanOrEqual(3);

    const fields = ledger.map((l) => l.fieldChanged);
    expect(fields).toContain('First Punch-In');
    expect(fields).toContain('Last Punch-Out');
    expect(fields).toContain('Break Added');

    const punchOutRow = ledger.find((l) => l.fieldChanged === 'Last Punch-Out');
    expect(punchOutRow?.adminId).toBe(adminId);
    expect(punchOutRow?.changedByRole).toBe('ADMIN');
    expect(punchOutRow?.employeeId).toBe(brokerId);
    expect(punchOutRow?.category).toBe('ATTENDANCE');
    expect(punchOutRow?.source).toBe('DIRECT_EDIT');
    expect(punchOutRow?.oldValue).toContain('02:00');
    expect(punchOutRow?.newValue).toContain('04:00');
    expect(punchOutRow?.reason).toContain('Verified biometric logs');

    const breakRow = ledger.find((l) => l.fieldChanged === 'Break Added');
    expect(breakRow?.category).toBe('BREAK');
    expect(breakRow?.oldValue).toBe('None');
    expect(breakRow?.newValue).toContain('22:00');
  });

  it('enforces backend ADMIN security gates on /api/admin/audit-logs and break regularization endpoints', async () => {
    // Non-admin BROKER denied access to audit ledger and break approve route
    authMock.mockResolvedValue({
      user: { id: brokerId, email: 'broker@capitalbridgelogistics.com', role: { code: 'BROKER' } },
    });

    const auditDenied = await auditLogsRouteGet(
      new Request('http://localhost:3001/api/admin/audit-logs')
    );
    expect(auditDenied.status).toBe(403);

    const approveDenied = await approveBreakRoutePost(
      new Request('http://localhost:3001/api/admin/break-regularizations/req_1/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: 'req_1' }) }
    );
    expect(approveDenied.status).toBe(403);

    // ADMIN blocked from submitting employee break requests
    authMock.mockResolvedValue({
      user: { id: adminId, email: 'admin@capitalbridgelogistics.com', role: { code: 'ADMIN' } },
    });
    const adminSubmitDenied = await breakRegSubmitPost(
      new Request('http://localhost:3001/api/break-regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    expect(adminSubmitDenied.status).toBe(403);

    // ADMIN allowed to read /api/admin/audit-logs
    const auditAllowed = await auditLogsRouteGet(
      new Request('http://localhost:3001/api/admin/audit-logs')
    );
    expect(auditAllowed.status).toBe(200);
  });
});
