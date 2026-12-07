import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getClientIp, isIpAllowed } from '@/lib/ipUtils';
import { isAccessAllowedFromIp } from '@/service/ipRestriction.service';
import { prisma } from '@/lib/prisma';

describe('Phase 12 Step 12.2: IP Utils & CRM-Synced AllowedIp Service (TS-IP-001)', () => {
  let adminId = '';
  let brokerId = '';
  let accountantRoleId = '';
  let accountantId = '';
  const createdIpIds: string[] = [];

  beforeEach(async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { role: { code: 'ADMIN' } },
    });
    const broker = await prisma.user.findFirstOrThrow({
      where: { role: { code: 'BROKER' } },
    });
    adminId = admin.id;
    brokerId = broker.id;

    // Clean any test-created allowed_ips
    await prisma.allowedIp.deleteMany({
      where: { label: { startsWith: 'TEST_HRM_IP_' } },
    });
  });

  afterAll(async () => {
    await prisma.allowedIp.deleteMany({
      where: { label: { startsWith: 'TEST_HRM_IP_' } },
    });
    if (accountantId) {
      await prisma.user.deleteMany({ where: { id: accountantId } });
    }
    if (accountantRoleId) {
      await prisma.rolePermission.deleteMany({
        where: { roleId: accountantRoleId, permissionCode: 'settings:ip-restrictions' },
      });
    }
    await prisma.$disconnect();
  });

  it('getClientIp extracts first x-forwarded-for hop, strips ::ffff:, and falls back to x-real-ip or 127.0.0.1', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': '103.163.224.78, 10.0.0.1' }))).toBe(
      '103.163.224.78'
    );
    expect(getClientIp(new Headers({ 'x-real-ip': '103.144.119.117' }))).toBe('103.144.119.117');
    expect(getClientIp({ 'x-forwarded-for': '::ffff:192.168.1.10' })).toBe('192.168.1.10');
    expect(getClientIp(new Headers())).toBe('127.0.0.1');
  });

  it('isIpAllowed matches exact IPv4, CIDR ranges, and loopback aliases', () => {
    const allowed = ['103.163.224.78', '192.168.1.0/24', '127.0.0.1'];
    expect(isIpAllowed('103.163.224.78', allowed)).toBe(true);
    expect(isIpAllowed('192.168.1.42', allowed)).toBe(true);
    expect(isIpAllowed('::ffff:192.168.1.99', allowed)).toBe(true);
    expect(isIpAllowed('::1', allowed)).toBe(true);
    expect(isIpAllowed('192.168.2.10', allowed)).toBe(false);
    expect(isIpAllowed('99.99.99.99', [])).toBe(false);
  });

  it('isAccessAllowedFromIp allows active whitelisted/CIDR IPs, blocks disabled/unknown IPs, and honors ADMIN & settings:ip-restrictions bypass', async () => {
    const ipActive = await prisma.allowedIp.create({
      data: {
        id: 'test_ip_active_1',
        ipAddress: '103.163.224.78',
        label: 'TEST_HRM_IP_OFFICE',
        isActive: true,
        createdByUserId: adminId,
      },
    });
    const ipCidr = await prisma.allowedIp.create({
      data: {
        id: 'test_ip_cidr_1',
        ipAddress: '192.168.10.0/24',
        label: 'TEST_HRM_IP_SUBNET',
        isActive: true,
        createdByUserId: adminId,
      },
    });
    const ipDisabled = await prisma.allowedIp.create({
      data: {
        id: 'test_ip_disabled_1',
        ipAddress: '203.0.113.50',
        label: 'TEST_HRM_IP_DISABLED',
        isActive: false,
        createdByUserId: adminId,
      },
    });
    createdIpIds.push(ipActive.id, ipCidr.id, ipDisabled.id);

    // Broker matches active exact & CIDR IPs
    expect(await isAccessAllowedFromIp(brokerId, '103.163.224.78')).toBe(true);
    expect(await isAccessAllowedFromIp(brokerId, '::ffff:192.168.10.55')).toBe(true);

    // Broker blocked on disabled IP and unlisted IP
    expect(await isAccessAllowedFromIp(brokerId, '203.0.113.50')).toBe(false);
    expect(await isAccessAllowedFromIp(brokerId, '99.99.99.99')).toBe(false);

    // ADMIN automatically bypasses IP restriction even from unlisted IP
    expect(await isAccessAllowedFromIp(adminId, '99.99.99.99')).toBe(true);

    // Explicitly disabling 127.0.0.1 blocks loopback for non-bypass users
    await prisma.allowedIp.create({
      data: {
        id: 'test_ip_loopback_off',
        ipAddress: '127.0.0.1',
        label: 'TEST_HRM_IP_NO_LOOPBACK',
        isActive: false,
        createdByUserId: adminId,
      },
    });
    expect(await isAccessAllowedFromIp(brokerId, '127.0.0.1')).toBe(false);
    expect(await isAccessAllowedFromIp(brokerId, '::1')).toBe(false);

    // Role granted 'settings:ip-restrictions' permission in CRM role_permissions bypasses IP check
    const accRole = await prisma.role.upsert({
      where: { code: 'ACCOUNTANT' },
      update: {},
      create: { id: 'role_acc_ip_test', code: 'ACCOUNTANT', name: 'Accountant' },
    });
    accountantRoleId = accRole.id;

    await prisma.permission.upsert({
      where: { code: 'settings:ip-restrictions' },
      update: {},
      create: {
        id: 'perm_settings_ip_test',
        code: 'settings:ip-restrictions',
        description: 'Manage IP Restrictions',
        category: 'SETTINGS',
      },
    });

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionCode: {
          roleId: accountantRoleId,
          permissionCode: 'settings:ip-restrictions',
        },
      },
      update: { isGranted: true },
      create: {
        id: 'rp_acc_ip_bypass',
        roleId: accountantRoleId,
        permissionCode: 'settings:ip-restrictions',
        isGranted: true,
      },
    });

    const accUser = await prisma.user.create({
      data: {
        id: 'user_acc_ip_test',
        name: 'Remote Accountant',
        email: 'acc_ip_test@capitalbridgelogistics.com',
        passwordHash: 'hash',
        roleId: accountantRoleId,
        isActive: true,
      },
    });
    accountantId = accUser.id;

    expect(await isAccessAllowedFromIp(accountantId, '99.99.99.99')).toBe(true);
  });
});
