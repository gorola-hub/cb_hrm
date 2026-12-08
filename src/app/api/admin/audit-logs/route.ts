import { NextResponse } from 'next/server';
import { errorResponse, requireAnyPermission } from '@/lib/apiHelpers';
import { getAuditLogsLedger } from '@/service/adminAttendance.service';
import { hasPermission } from '@/service/permission.service';

const KNOWN_CATEGORIES = new Set(['ATTENDANCE', 'BREAK', 'LEAVE', 'LEAVE_BALANCE']);

export async function GET(request: Request) {
  try {
    const { user, response } = await requireAnyPermission([
      'attendance:audit-log',
      'leave:audit-log',
    ]);
    if (response || !user) return response!;

    const [canAttendanceAudit, canLeaveAudit] = await Promise.all([
      hasPermission(user.id, 'attendance:audit-log'),
      hasPermission(user.id, 'leave:audit-log'),
    ]);

    const allowedCategories: string[] = [
      ...(canAttendanceAudit ? ['ATTENDANCE', 'BREAK'] : []),
      ...(canLeaveAudit ? ['LEAVE', 'LEAVE_BALANCE'] : []),
    ];

    const url = new URL(request.url);
    const employeeId = url.searchParams.get('employeeId') || undefined;
    const actorId = url.searchParams.get('actorId') || url.searchParams.get('adminId') || undefined;
    const categoryParam = url.searchParams.get('category')?.trim().toUpperCase() || undefined;

    let requestedCategories: string[] | undefined;
    if (categoryParam && categoryParam !== 'ALL') {
      if (categoryParam === 'ATTENDANCE_ALL') {
        requestedCategories = ['ATTENDANCE', 'BREAK'];
      } else if (categoryParam === 'LEAVE_ALL') {
        requestedCategories = ['LEAVE', 'LEAVE_BALANCE'];
      } else {
        requestedCategories = categoryParam
          .split(',')
          .map((c) => c.trim().toUpperCase())
          .filter((c) => KNOWN_CATEGORIES.has(c));
      }

      if (requestedCategories.length === 0) {
        return errorResponse('VALIDATION_ERROR', 'Invalid audit log category filter.', 400);
      }

      const unauthorized = requestedCategories.some((c) => !allowedCategories.includes(c));
      if (unauthorized) {
        return errorResponse(
          'AUTH_FORBIDDEN',
          'You do not have permission to view this audit log category.',
          403
        );
      }
    }

    const workDate = url.searchParams.get('workDate') || undefined;
    const limitParam = Number(url.searchParams.get('limit'));
    const limit = Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 500 ? limitParam : 150;

    const logs = await getAuditLogsLedger({
      employeeId,
      actorId,
      categories: requestedCategories ?? allowedCategories,
      workDate,
      limit,
    });

    return NextResponse.json({ success: true, logs }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load regularization audit logs.', 500);
  }
}
