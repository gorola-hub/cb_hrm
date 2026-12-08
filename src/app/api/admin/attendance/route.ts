import { NextResponse } from 'next/server';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { ALLOWED_ATTENDANCE_ROLES } from '@/lib/constants';
import { DisallowedRosterRoleError, getLiveRoster } from '@/service/adminAttendance.service';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission('attendance:view-all');
    if (response) return response;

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
    const singleRoleCode = searchParams.get('roleCode')?.trim().toUpperCase() || undefined;

    const rolesToValidate = [...rawRoleCodes, ...(singleRoleCode ? [singleRoleCode] : [])];
    const disallowed = rolesToValidate.filter(
      (code) =>
        !ALLOWED_ATTENDANCE_ROLES.includes(code as (typeof ALLOWED_ATTENDANCE_ROLES)[number])
    );
    if (disallowed.length > 0) {
      return errorResponse(
        'VALIDATION_ERROR',
        `Only BROKER and ACCOUNTANT roles can be selected in the attendance roster filter (${disallowed.join(', ')}).`,
        400
      );
    }

    const data = await getLiveRoster({
      date: rawDateParam || undefined,
      shiftId: searchParams.get('shiftId') || undefined,
      roleCodes: hasRoleCodesParam ? rawRoleCodes : undefined,
      roleCode: singleRoleCode,
      designationCode: searchParams.get('designationCode') || undefined,
      status: searchParams.get('status') || undefined,
      search: searchParams.get('search') || undefined,
    });

    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error) {
    if (error instanceof DisallowedRosterRoleError) {
      return errorResponse('VALIDATION_ERROR', error.message, 400);
    }
    return errorResponse('INTERNAL_ERROR', 'Failed to load live attendance roster.', 500);
  }
}

