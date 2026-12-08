import { prisma } from '@/lib/prisma';
import {
  HRM_PERMISSIONS,
  HRM_ADMIN_PERMISSIONS,
  type HrmPermissionCode,
} from '@/lib/permissions';

export { HRM_PERMISSIONS, HRM_ADMIN_PERMISSIONS, type HrmPermissionCode };

async function getUserRoleMeta(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      roleId: true,
      role: {
        select: {
          code: true,
        },
      },
    },
  });
}

/**
 * Returns live granted permission codes for a user from CRM `role_permissions`.
 * `ADMIN` always bypasses and receives all HRM permissions (union DB permissions).
 */
export async function getUserPermissions(userId: string): Promise<string[]> {
  const user = await getUserRoleMeta(userId);
  if (!user || !user.isActive) return [];

  if (user.role?.code?.toUpperCase() === 'ADMIN') {
    const dbPermissions = await prisma.permission.findMany({
      select: { code: true },
    });
    return Array.from(
      new Set<string>([...HRM_PERMISSIONS, ...dbPermissions.map((p) => p.code)])
    );
  }

  const grants = await prisma.rolePermission.findMany({
    where: { roleId: user.roleId, isGranted: true },
    select: { permissionCode: true },
  });
  return grants.map((g) => g.permissionCode);
}

/**
 * Checks whether a signed-in active user has a specific permission in `role_permissions`.
 * `ADMIN` always returns true.
 */
export async function hasPermission(userId: string, permissionCode: string): Promise<boolean> {
  const user = await getUserRoleMeta(userId);
  if (!user || !user.isActive) return false;

  if (user.role?.code?.toUpperCase() === 'ADMIN') {
    return true;
  }

  const grant = await prisma.rolePermission.findUnique({
    where: {
      roleId_permissionCode: {
        roleId: user.roleId,
        permissionCode,
      },
    },
    select: { isGranted: true },
  });

  return grant?.isGranted === true;
}

/**
 * Checks whether a signed-in active user holds at least one of the specified permissions.
 * `ADMIN` always returns true.
 */
export async function hasAnyPermission(
  userId: string,
  permissionCodes: readonly string[]
): Promise<boolean> {
  if (permissionCodes.length === 0) return false;

  const user = await getUserRoleMeta(userId);
  if (!user || !user.isActive) return false;

  if (user.role?.code?.toUpperCase() === 'ADMIN') {
    return true;
  }

  const grant = await prisma.rolePermission.findFirst({
    where: {
      roleId: user.roleId,
      permissionCode: { in: [...permissionCodes] },
      isGranted: true,
    },
    select: { id: true },
  });

  return grant !== null;
}

/**
 * Returns true if a non-ADMIN actor is attempting an administrative approval/rejection/edit on their own record.
 */
export async function isNonAdminSelfAction(
  actorId: string,
  targetUserId: string
): Promise<boolean> {
  if (!actorId || actorId !== targetUserId) return false;
  const user = await getUserRoleMeta(actorId);
  return user?.role?.code?.toUpperCase() !== 'ADMIN';
}
