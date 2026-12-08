import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { rejectBreakRegularizationRequest } from '@/service/breakRegularization.service';

const rejectSchema = z.object({
  adminNotes: z.string().optional().default(''),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requirePermission('attendance:edit');
    if (response || !user) return response!;

    const body = await request.json().catch(() => null);
    const parsed = rejectSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse('VALIDATION_ERROR', 'Invalid rejection payload.', 400);
    }

    const { id } = await context.params;
    const result = await rejectBreakRegularizationRequest(
      id,
      user.id,
      parsed.data.adminNotes
    );
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json({ success: true, request: result.request }, { status: 200 });
  } catch {
    return errorResponse(
      'INTERNAL_ERROR',
      'Failed to reject break regularization request.',
      500
    );
  }
}
