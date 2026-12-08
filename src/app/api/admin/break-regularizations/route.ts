import { NextResponse } from 'next/server';
import { RegularizationStatus } from '@prisma/client';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { listAdminBreakRegularizations } from '@/service/breakRegularization.service';

const VALID_STATUSES = new Set<string>(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);

export async function GET(request: Request) {
  try {
    const { user, response } = await requirePermission('attendance:edit');
    if (response || !user) return response!;

    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status')?.toUpperCase() ?? '';
    const statusFilter =
      statusParam && statusParam !== 'ALL' && VALID_STATUSES.has(statusParam)
        ? (statusParam as RegularizationStatus)
        : undefined;

    const data = await listAdminBreakRegularizations(statusFilter);
    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load break regularization queue.', 500);
  }
}
