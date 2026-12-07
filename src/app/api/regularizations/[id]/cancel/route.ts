import { NextResponse } from 'next/server';
import { errorResponse, requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import { cancelMyRegularization } from '@/service/regularization.service';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    const { id } = await context.params;
    const result = await cancelMyRegularization(user.id, id);
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json({ success: true, request: result.request }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to cancel regularization request.', 500);
  }
}
