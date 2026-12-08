import { NextResponse } from 'next/server';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { ALLOWED_ATTENDANCE_ROLES } from '@/lib/constants';
import { getISTDateString } from '@/lib/dateUtils';
import { findUserSummaryById } from '@/repository/adminAttendance.repository';
import { getMonthlyAttendance } from '@/service/attendance.service';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const { response } = await requirePermission('attendance:view-all');
    if (response) return response;

    const { userId } = await context.params;
    const targetUser = await findUserSummaryById(userId);
    if (!targetUser) {
      return errorResponse('USER_NOT_FOUND', 'Employee not found.', 404);
    }

    const roleCode = targetUser.role?.code?.toUpperCase() ?? '';
    if (
      !ALLOWED_ATTENDANCE_ROLES.includes(
        roleCode as (typeof ALLOWED_ATTENDANCE_ROLES)[number]
      )
    ) {
      return errorResponse(
        'ATT_ROLE_NOT_ELIGIBLE',
        'Attendance records are not tracked for this role.',
        403
      );
    }

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get('month') || getISTDateString().slice(0, 7);
    if (!MONTH_REGEX.test(monthParam)) {
      return errorResponse('VALIDATION_ERROR', 'Invalid month format. Expected YYYY-MM.', 400);
    }

    const data = await getMonthlyAttendance(userId, monthParam);
    return NextResponse.json(
      {
        success: true,
        employee: {
          id: targetUser.id,
          name: targetUser.name,
          alias: targetUser.alias,
          role: targetUser.role,
        },
        data,
      },
      { status: 200 }
    );
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load employee monthly calendar.', 500);
  }
}
