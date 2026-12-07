import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import bcrypt from 'bcryptjs';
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

import { authenticateUser } from '@/service/auth.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as todayGet } from '@/app/api/attendance/today/route';
import { POST as leavePost } from '@/app/api/leaves/route';
import { GET as adminRosterGet } from '@/app/api/admin/attendance/route';
import { GET as ssoTokenGet } from '@/app/api/auth/sso/token/route';

describe('Phase 12 Step 12.2: Backend IP Enforcement Across Login & Protected APIs (TS-IP-002..004)', () => {
  let adminId = '';
  let brokerId = '';
  const brokerEmail = 'ip_route_broker@capitalbridgelogistics.com';

  beforeEach(async () => {
    vi.clearAllMocks();

    const admin = await prisma.user.findFirstOrThrow({ where: { role: { code: 'ADMIN' } } });
    adminId = admin.id;

    await prisma.allowedIp.deleteMany({
      where: { label: { startsWith: 'TEST_ROUTE_IP_' } },
    });
    await prisma.user.deleteMany({ where: { email: brokerEmail } });

    const brokerRole = await prisma.role.findFirstOrThrow({ where: { code: 'BROKER' } });
    const hash = await bcrypt.hash('TestPass123!', 10);
    const createdBroker = await prisma.user.create({
      data: {
        id: 'user_ip_route_broker',
        name: 'IP Route Broker',
        email: brokerEmail,
        passwordHash: hash,
        roleId: brokerRole.id,
        isActive: true,
      },
    });
    brokerId = createdBroker.id;

    await prisma.allowedIp.create({
      data: {
        id: 'ip_route_office_1',
        ipAddress: '103.163.224.78',
        label: 'TEST_ROUTE_IP_OFFICE',
        isActive: true,
        createdByUserId: adminId,
      },
    });
  });

  afterAll(async () => {
    await prisma.allowedIp.deleteMany({
      where: { label: { startsWith: 'TEST_ROUTE_IP_' } },
    });
    await prisma.user.deleteMany({ where: { email: brokerEmail } });
    await prisma.$disconnect();
  });

  it('TS-IP-002: rejects login from unauthorized IP and permits login from active whitelisted IP', async () => {
    const blockedServiceRes = await authenticateUser({
      email: brokerEmail,
      password: 'TestPass123!',
      clientIp: '99.99.99.99',
    });
    expect(blockedServiceRes.success).toBe(false);
    if (!blockedServiceRes.success) {
      expect(blockedServiceRes.error.code).toBe('AUTH_UNAUTHORIZED_IP');
    }

    const reqBlocked = new Request('http://localhost:3001/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '99.99.99.99',
      },
      body: JSON.stringify({ email: brokerEmail, password: 'TestPass123!' }),
    });
    const loginBlockedRes = await loginPost(reqBlocked);
    expect(loginBlockedRes.status).toBe(403);
    const loginBlockedJson = await loginBlockedRes.json();
    expect(loginBlockedJson.error.code).toBe('AUTH_UNAUTHORIZED_IP');

    const reqAllowed = new Request('http://localhost:3001/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '103.163.224.78',
      },
      body: JSON.stringify({ email: brokerEmail, password: 'TestPass123!' }),
    });
    const loginAllowedRes = await loginPost(reqAllowed);
    expect(loginAllowedRes.status).toBe(200);
  });

  it('TS-IP-004: blocks attendance, leave, admin, and SSO token APIs with 403 IP_RESTRICTED from unlisted IPs while bypassing ADMIN', async () => {
    authMock.mockResolvedValue({
      user: {
        id: brokerId,
        email: brokerEmail,
        role: { id: 'r_b', code: 'BROKER', name: 'Broker' },
      },
    });
    headersMock.mockResolvedValue(new Headers({ 'x-forwarded-for': '99.99.99.99' }));

    const todayBlocked = await todayGet();
    expect(todayBlocked.status).toBe(403);
    expect((await todayBlocked.json()).error.code).toBe('IP_RESTRICTED');

    const leaveBlocked = await leavePost(
      new Request('http://localhost:3001/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '99.99.99.99' },
        body: JSON.stringify({}),
      })
    );
    expect(leaveBlocked.status).toBe(403);
    expect((await leaveBlocked.json()).error.code).toBe('IP_RESTRICTED');

    const ssoBlocked = await ssoTokenGet(
      new Request('http://localhost:3001/api/auth/sso/token', {
        headers: { 'x-forwarded-for': '99.99.99.99' },
      })
    );
    expect(ssoBlocked.status).toBe(403);
    expect((await ssoBlocked.json()).error.code).toBe('IP_RESTRICTED');

    // ADMIN still succeeds from unlisted IP
    authMock.mockResolvedValue({
      user: {
        id: adminId,
        email: 'admin@capitalbridgelogistics.com',
        role: { id: 'r_a', code: 'ADMIN', name: 'Admin' },
      },
    });
    const adminRes = await adminRosterGet(
      new Request('http://localhost:3001/api/admin/attendance?roleCodes=BROKER', {
        headers: { 'x-forwarded-for': '99.99.99.99' },
      })
    );
    expect(adminRes.status).toBe(200);
  });
});
