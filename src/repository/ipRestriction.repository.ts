import { prisma } from '@/lib/prisma';

/**
 * Read-only queries against CRM-owned `allowed_ips` and `role_permissions` tables.
 */

export async function findActiveAllowedIpStrings(): Promise<string[]> {
  const rows = await prisma.allowedIp.findMany({
    where: { isActive: true },
    select: { ipAddress: true },
  });
  return rows.map((r) => r.ipAddress);
}

export async function findDisabledAllowedIpStrings(): Promise<string[]> {
  const rows = await prisma.allowedIp.findMany({
    where: { isActive: false },
    select: { ipAddress: true },
  });
  return rows.map((r) => r.ipAddress);
}

export async function hasIpBypassPermission(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      role: {
        select: {
          id: true,
          code: true,
        },
      },
    },
  });

  if (!user || !user.isActive || !user.role) {
    return false;
  }

  if (user.role.code.toUpperCase() === 'ADMIN') {
    return true;
  }

  const rolePerm = await prisma.rolePermission.findUnique({
    where: {
      roleId_permissionCode: {
        roleId: user.role.id,
        permissionCode: 'settings:ip-restrictions',
      },
    },
    select: { isGranted: true },
  });

  return rolePerm?.isGranted === true;
}
