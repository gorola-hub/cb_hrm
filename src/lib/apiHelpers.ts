import { ALLOWED_ATTENDANCE_ROLES, EXCLUDED_LEAVE_APPLICANT_ROLES } from '@/lib/constants';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getClientIp } from '@/lib/ipUtils';
import { isAccessAllowedFromIp } from '@/service/ipRestriction.service';
import { hasAnyPermission, hasPermission } from '@/service/permission.service';

export function errorResponse(code: string, message: string, status: number = 400) {
  return NextResponse.json(
    {
      success: false,
      error: { code, message },
    },
    { status }
  );
}

async function resolveSafeRequestIp(requestHeaders?: Headers): Promise<string | null> {
  if (requestHeaders) {
    return getClientIp(requestHeaders);
  }
  try {
    const { headers } = await import('next/headers');
    const hList = await headers();
    return getClientIp(hList);
  } catch {
    return null;
  }
}

export async function requireAuthenticatedUser(requestHeaders?: Headers) {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      user: null,
      response: errorResponse('AUTH_UNAUTHORIZED', 'You must be signed in to perform this action.', 401),
    };
  }

  const clientIp = await resolveSafeRequestIp(requestHeaders);
  if (clientIp) {
    const ipPermitted = await isAccessAllowedFromIp(session.user.id, clientIp);
    if (!ipPermitted) {
      return {
        user: null,
        response: errorResponse(
          'IP_RESTRICTED',
          'Access denied: Your IP address is not authorized.',
          403
        ),
      };
    }
  }

  return { user: session.user, response: null };
}

export async function requireAdminUser(requestHeaders?: Headers) {
  const { user, response } = await requireAuthenticatedUser(requestHeaders);
  if (response || !user) {
    return { user: null, response };
  }
  if (user.role?.code !== 'ADMIN') {
    return {
      user: null,
      response: errorResponse(
        'AUTH_FORBIDDEN',
        'Administrator privileges are required to perform this action.',
        403
      ),
    };
  }
  return { user, response: null };
}

/**
 * Enforces authentication, IP restriction (first), and a live DB permission check in `role_permissions`.
 * `ADMIN` always bypasses permission grants (after passing auth & IP checks).
 */
export async function requirePermission(permissionCode: string, requestHeaders?: Headers) {
  const { user, response } = await requireAuthenticatedUser(requestHeaders);
  if (response || !user) {
    return { user: null, response };
  }

  const allowed = await hasPermission(user.id, permissionCode);
  if (!allowed) {
    return {
      user: null,
      response: errorResponse(
        'AUTH_FORBIDDEN',
        `Permission '${permissionCode}' is required to perform this action.`,
        403
      ),
    };
  }

  return { user, response: null };
}

/**
 * Enforces authentication, IP restriction (first), and at least one live DB permission grant in `role_permissions`.
 * `ADMIN` always bypasses permission grants (after passing auth & IP checks).
 */
export async function requireAnyPermission(
  permissionCodes: readonly string[],
  requestHeaders?: Headers
) {
  const { user, response } = await requireAuthenticatedUser(requestHeaders);
  if (response || !user) {
    return { user: null, response };
  }

  const allowed = await hasAnyPermission(user.id, permissionCodes);
  if (!allowed) {
    return {
      user: null,
      response: errorResponse(
        'AUTH_FORBIDDEN',
        'You do not have permission to perform this action.',
        403
      ),
    };
  }

  return { user, response: null };
}

/**
 * Ensures the signed-in user is permitted to view or submit personal leave requests.
 * Administrative and executive oversight roles (ADMIN, OWNER) are blocked at the API boundary.
 */
export async function requireLeaveApplicantUser(requestHeaders?: Headers) {
  const { user, response } = await requireAuthenticatedUser(requestHeaders);
  if (response || !user) {
    return { user: null, response };
  }
  const roleCode = user.role?.code?.toUpperCase() ?? '';
  if (
    EXCLUDED_LEAVE_APPLICANT_ROLES.includes(
      roleCode as (typeof EXCLUDED_LEAVE_APPLICANT_ROLES)[number]
    )
  ) {
    return {
      user: null,
      response: errorResponse(
        'AUTH_FORBIDDEN',
        'Personal leave requests are disabled for this role.',
        403
      ),
    };
  }
  return { user, response: null };
}

/**
 * Ensures the signed-in user belongs to an attendance-eligible role (BROKER or ACCOUNTANT).
 * ADMIN and OWNER are blocked at the API boundary with 403 ATT_ROLE_NOT_ELIGIBLE.
 */
export async function requireAttendanceParticipantUser(requestHeaders?: Headers) {
  const { user, response } = await requireAuthenticatedUser(requestHeaders);
  if (response || !user) {
    return { user: null, response };
  }
  const roleCode = user.role?.code?.toUpperCase() ?? '';
  if (
    !ALLOWED_ATTENDANCE_ROLES.includes(
      roleCode as (typeof ALLOWED_ATTENDANCE_ROLES)[number]
    )
  ) {
    return {
      user: null,
      response: errorResponse(
        'ATT_ROLE_NOT_ELIGIBLE',
        'Personal attendance tracking is disabled for this role.',
        403
      ),
    };
  }
  return { user, response: null };
}

