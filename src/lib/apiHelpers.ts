import { ALLOWED_ATTENDANCE_ROLES, EXCLUDED_LEAVE_APPLICANT_ROLES } from '@/lib/constants';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

export function errorResponse(code: string, message: string, status: number = 400) {
  return NextResponse.json(
    {
      success: false,
      error: { code, message },
    },
    { status }
  );
}

export async function requireAuthenticatedUser() {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      user: null,
      response: errorResponse('AUTH_UNAUTHORIZED', 'You must be signed in to perform this action.', 401),
    };
  }
  return { user: session.user, response: null };
}

export async function requireAdminUser() {
  const { user, response } = await requireAuthenticatedUser();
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
 * Ensures the signed-in user is permitted to view or submit personal leave requests.
 * Administrative and executive oversight roles (ADMIN, OWNER) are blocked at the API boundary.
 */
export async function requireLeaveApplicantUser() {
  const { user, response } = await requireAuthenticatedUser();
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
export async function requireAttendanceParticipantUser() {
  const { user, response } = await requireAuthenticatedUser();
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

