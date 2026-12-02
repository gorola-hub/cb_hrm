import { NextResponse } from 'next/server';
import { errorResponse, requireAdminUser } from '@/lib/apiHelpers';
import { EXCLUDED_ROSTER_ROLES } from '@/lib/constants';
import { getISTDateString } from '@/lib/dateUtils';
import { DisallowedRosterRoleError, getLiveRoster } from '@/service/adminAttendance.service';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  try {
    const { response } = await requireAdminUser();
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get('date') || getISTDateString();

    if (!DATE_REGEX.test(dateParam)) {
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
    const disallowed = rolesToValidate.filter((code) =>
      EXCLUDED_ROSTER_ROLES.includes(code as (typeof EXCLUDED_ROSTER_ROLES)[number])
    );
    if (disallowed.length > 0) {
      return errorResponse(
        'VALIDATION_ERROR',
        `ADMIN and OWNER roles cannot be selected in the attendance roster filter (${disallowed.join(', ')}).`,
        400
      );
    }

    const data = await getLiveRoster({
      date: dateParam,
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

