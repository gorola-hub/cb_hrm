import { NextResponse } from 'next/server';
import { errorResponse, requireAdminUser } from '@/lib/apiHelpers';
import { getAuditLogsLedger } from '@/service/adminAttendance.service';

export async function GET(request: Request) {
  try {
    const { user, response } = await requireAdminUser();
    if (response || !user) return response!;

    const url = new URL(request.url);
    const employeeId = url.searchParams.get('employeeId') || undefined;
    const adminId = url.searchParams.get('adminId') || undefined;
    const categoryParam = url.searchParams.get('category')?.toUpperCase() || undefined;
    const category =
      categoryParam === 'ATTENDANCE' || categoryParam === 'BREAK'
        ? categoryParam
        : undefined;
    const workDate = url.searchParams.get('workDate') || undefined;
    const limitParam = Number(url.searchParams.get('limit'));
    const limit = Number.isFinite(limitParam) && limitParam > 0 && limitParam <= 500 ? limitParam : 150;

    const logs = await getAuditLogsLedger({
      employeeId,
      adminId,
      category,
      workDate,
      limit,
    });

    return NextResponse.json({ success: true, logs }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load regularization audit logs.', 500);
  }
}
