import { NextResponse } from 'next/server';
import { RegularizationStatus } from '@prisma/client';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { listAdminRegularizations } from '@/service/regularization.service';

const VALID_STATUSES: RegularizationStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission('attendance:edit');
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status');

    let statusFilter: RegularizationStatus | undefined;
    if (statusParam && statusParam !== 'ALL') {
      if (!VALID_STATUSES.includes(statusParam as RegularizationStatus)) {
        return errorResponse('VALIDATION_ERROR', 'Invalid regularization status filter.', 400);
      }
      statusFilter = statusParam as RegularizationStatus;
    }

    const data = await listAdminRegularizations(statusFilter);
    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load regularization requests.', 500);
  }
}
