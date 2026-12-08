import { NextResponse } from 'next/server';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { rejectRegularizationRequest } from '@/service/regularization.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requirePermission('attendance:edit');
    if (response || !user) return response!;

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const adminNotes = typeof body?.adminNotes === 'string' ? body.adminNotes : '';

    const result = await rejectRegularizationRequest(id, user.id, adminNotes);
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json({ success: true, request: result.request }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to reject regularization request.', 500);
  }
}
