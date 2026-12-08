import { NextResponse } from 'next/server';
import { errorResponse, requireAnyPermission } from '@/lib/apiHelpers';
import { ALLOWED_ATTENDANCE_ROLES } from '@/lib/constants';
import {
  DisallowedRosterRoleError,
  getAdminDashboardSnapshot,
} from '@/service/adminAttendance.service';
import { HRM_ADMIN_PERMISSIONS, hasPermission } from '@/service/permission.service';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  try {
    const { user, response } = await requireAnyPermission(HRM_ADMIN_PERMISSIONS);
    if (response || !user) return response!;

    const { searchParams } = new URL(request.url);
    const rawDateParam = searchParams.get('date');

    if (rawDateParam && !DATE_REGEX.test(rawDateParam)) {
      return errorResponse('VALIDATION_ERROR', 'Invalid date format. Expected YYYY-MM-DD.', 400);
    }

    const hasRoleCodesParam = searchParams.has('roleCodes');
    const rawRoleCodes = searchParams
      .getAll('roleCodes')
      .flatMap((value) => value.split(','))
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);

    const disallowed = rawRoleCodes.filter(
      (code) =>
        !ALLOWED_ATTENDANCE_ROLES.includes(code as (typeof ALLOWED_ATTENDANCE_ROLES)[number])
    );
    if (disallowed.length > 0) {
      return errorResponse(
        'VALIDATION_ERROR',
        `Only BROKER and ACCOUNTANT roles can be selected (${disallowed.join(', ')}).`,
        400
      );
    }

    const [includeAttendanceView, includeRegularizations, includeLeaves] = await Promise.all([
      hasPermission(user.id, 'attendance:view-all'),
      hasPermission(user.id, 'attendance:edit'),
      hasPermission(user.id, 'leave:approve'),
    ]);

    const data = await getAdminDashboardSnapshot(
      {
        date: rawDateParam || undefined,
        roleCodes: hasRoleCodesParam ? rawRoleCodes : undefined,
      },
      {
        includeAttendanceView,
        includeRegularizations,
        includeLeaves,
      }
    );

    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error) {
    if (error instanceof DisallowedRosterRoleError) {
      return errorResponse('VALIDATION_ERROR', error.message, 400);
    }
    return errorResponse('INTERNAL_ERROR', 'Failed to load admin dashboard snapshot.', 500);
  }
}
