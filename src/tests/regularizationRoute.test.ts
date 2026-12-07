import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { GET as getMyRegsHandler, POST as submitRegHandler } from '@/app/api/regularizations/route';
import { POST as cancelRegHandler } from '@/app/api/regularizations/[id]/cancel/route';
import { GET as getAdminRegsHandler } from '@/app/api/admin/regularizations/route';
import { POST as approveRegHandler } from '@/app/api/admin/regularizations/[id]/approve/route';
import { POST as rejectRegHandler } from '@/app/api/admin/regularizations/[id]/reject/route';
import { GET as getEmployeeMonthlyHandler } from '@/app/api/admin/attendance/employee/[userId]/monthly/route';
import { GET as getAdminDashboardHandler } from '@/app/api/admin/dashboard/route';
import { prisma } from '@/lib/prisma';

let mockUser: { id: string; email: string; role: { code: string; name: string } } | null = null;

vi.mock('@/lib/auth', () => ({
  auth: () => Promise.resolve(mockUser ? { user: mockUser } : null),
}));

describe('Phase 11 Step 11.4: Regularization, Admin Dashboard & Employee Calendar API Routes', () => {
  let brokerId = '';
  let brokerEmail = '';
  let adminId = '';
  let adminEmail = '';

  function createRequest(url: string, method: string = 'GET', body?: unknown): Request {
    return new Request(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  async function cleanup() {
    if (brokerId) {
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
    const broker = await prisma.user.findFirstOrThrow({
      where: { email: 'broker@capitalbridgelogistics.com' },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: { email: 'admin@capitalbridgelogistics.com' },
    });
    brokerId = broker.id;
    brokerEmail = broker.email;
    adminId = admin.id;
    adminEmail = admin.email;
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  it('enforces auth & role guards across employee/admin regularization, employee calendar, and admin dashboard routes', async () => {
    mockUser = null;
    expect((await getMyRegsHandler()).status).toBe(401);
    expect(
      (await getAdminRegsHandler(createRequest('http://localhost:3001/api/admin/regularizations')))
        .status
    ).toBe(401);
    expect(
      (await getAdminDashboardHandler(createRequest('http://localhost:3001/api/admin/dashboard')))
        .status
    ).toBe(401);

    // ADMIN blocked from submitting employee regularization
    mockUser = { id: adminId, email: adminEmail, role: { code: 'ADMIN', name: 'Admin' } };
    const adminSubmitRes = await submitRegHandler(
      createRequest('http://localhost:3001/api/regularizations', 'POST', {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Test',
      })
    );
    expect(adminSubmitRes.status).toBe(403);
    expect((await adminSubmitRes.json()).error.code).toBe('ATT_ROLE_NOT_ELIGIBLE');

    // ADMIN cannot request ADMIN's own monthly attendance calendar via employee calendar route
    const adminSelfCal = await getEmployeeMonthlyHandler(
      createRequest(`http://localhost:3001/api/admin/attendance/employee/${adminId}/monthly?month=2026-12`),
      { params: Promise.resolve({ userId: adminId }) }
    );
    expect(adminSelfCal.status).toBe(403);

    // BROKER blocked from admin endpoints
    mockUser = { id: brokerId, email: brokerEmail, role: { code: 'BROKER', name: 'Broker' } };
    expect(
      (await getAdminRegsHandler(createRequest('http://localhost:3001/api/admin/regularizations')))
        .status
    ).toBe(403);
    expect(
      (
        await approveRegHandler(
          createRequest('http://localhost:3001/api/admin/regularizations/reg_1/approve', 'POST', {}),
          { params: Promise.resolve({ id: 'reg_1' }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await getEmployeeMonthlyHandler(
          createRequest(
            `http://localhost:3001/api/admin/attendance/employee/${brokerId}/monthly?month=2026-12`
          ),
          { params: Promise.resolve({ userId: brokerId }) }
        )
      ).status
    ).toBe(403);
    expect(
      (await getAdminDashboardHandler(createRequest('http://localhost:3001/api/admin/dashboard')))
        .status
    ).toBe(403);
  });

  it('supports full route lifecycle: submit, cancel, admin approve/reject, employee calendar, and admin dashboard snapshot', async () => {
    // 1. Broker submits & cancels
    mockUser = { id: brokerId, email: brokerEmail, role: { code: 'BROKER', name: 'Broker' } };
    const sub1 = await submitRegHandler(
      createRequest('http://localhost:3001/api/regularizations', 'POST', {
        workDate: '2026-12-03',
        requestedPunchIn: '2026-12-03T19:00:00+05:30',
        requestedPunchOut: '2026-12-04T04:00:00+05:30',
        reason: 'Missed punch out',
      })
    );
    expect(sub1.status).toBe(201);
    const sub1Json = await sub1.json();

    const cancelRes = await cancelRegHandler(
      createRequest(`http://localhost:3001/api/regularizations/${sub1Json.request.id}/cancel`, 'POST'),
      { params: Promise.resolve({ id: sub1Json.request.id }) }
    );
    expect(cancelRes.status).toBe(200);

    // 2. Broker submits a fresh request
    const sub2 = await submitRegHandler(
      createRequest('http://localhost:3001/api/regularizations', 'POST', {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Forgot punch out',
      })
    );
    expect(sub2.status).toBe(201);
    const sub2Json = await sub2.json();

    // Duplicate -> 409
    const dup = await submitRegHandler(
      createRequest('http://localhost:3001/api/regularizations', 'POST', {
        workDate: '2026-12-04',
        requestedPunchIn: '2026-12-04T19:00:00+05:30',
        requestedPunchOut: '2026-12-05T04:00:00+05:30',
        reason: 'Dup',
      })
    );
    expect(dup.status).toBe(409);

    // 3. Admin views dashboard snapshot + regularizations + employee calendar + approves
    mockUser = { id: adminId, email: adminEmail, role: { code: 'ADMIN', name: 'Admin' } };

    const dashRes = await getAdminDashboardHandler(
      createRequest('http://localhost:3001/api/admin/dashboard?date=2026-12-04')
    );
    expect(dashRes.status).toBe(200);
    const dashJson = await dashRes.json();
    expect(dashJson.success).toBe(true);
    expect(dashJson.data.donut).toBeDefined();
    expect(dashJson.data.pendingRegularizationCount).toBeGreaterThanOrEqual(1);
    expect(dashJson.data.pendingRegularizationsPreview.length).toBeLessThanOrEqual(2);

    const approveRes = await approveRegHandler(
      createRequest(
        `http://localhost:3001/api/admin/regularizations/${sub2Json.request.id}/approve`,
        'POST',
        { adminNotes: 'Approved' }
      ),
      { params: Promise.resolve({ id: sub2Json.request.id }) }
    );
    expect(approveRes.status).toBe(200);

    const calRes = await getEmployeeMonthlyHandler(
      createRequest(
        `http://localhost:3001/api/admin/attendance/employee/${brokerId}/monthly?month=2026-12`
      ),
      { params: Promise.resolve({ userId: brokerId }) }
    );
    expect(calRes.status).toBe(200);
    const calJson = await calRes.json();
    const dec4 = calJson.data.days.find((d: { date: string }) => d.date === '2026-12-04');
    expect(dec4?.status).toBe('P');
    expect(dec4?.isRegularized).toBe(true);

    // Reject endpoint sanity check on missing notes
    const sub3Res = await (async () => {
      mockUser = { id: brokerId, email: brokerEmail, role: { code: 'BROKER', name: 'Broker' } };
      return submitRegHandler(
        createRequest('http://localhost:3001/api/regularizations', 'POST', {
          workDate: '2026-12-02',
          requestedPunchIn: '2026-12-02T19:00:00+05:30',
          requestedPunchOut: '2026-12-03T04:00:00+05:30',
          reason: 'Power cut',
        })
      );
    })();
    const sub3Json = await sub3Res.json();
    mockUser = { id: adminId, email: adminEmail, role: { code: 'ADMIN', name: 'Admin' } };
    const rejBlank = await rejectRegHandler(
      createRequest(
        `http://localhost:3001/api/admin/regularizations/${sub3Json.request.id}/reject`,
        'POST',
        { adminNotes: '' }
      ),
      { params: Promise.resolve({ id: sub3Json.request.id }) }
    );
    expect(rejBlank.status).toBe(400);
  });
});
