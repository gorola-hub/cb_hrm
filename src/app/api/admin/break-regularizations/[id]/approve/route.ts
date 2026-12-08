import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { approveBreakRegularizationRequest } from '@/service/breakRegularization.service';

const approveSchema = z
  .object({
    requestedBreakStart: z.string().optional(),
    requestedBreakEnd: z.string().optional(),
    adminNotes: z.string().optional(),
  })
  .optional();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requirePermission('attendance:edit');
    if (response || !user) return response!;

    const body = await request.json().catch(() => ({}));
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse('VALIDATION_ERROR', 'Invalid approval payload.', 400);
    }

    const { id } = await context.params;
    const result = await approveBreakRegularizationRequest(id, user.id, parsed.data ?? {});
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json(
      {
        success: true,
        request: result.request,
        record: result.record,
        auditLog: result.auditLog,
      },
      { status: 200 }
    );
  } catch {
    return errorResponse(
      'INTERNAL_ERROR',
      'Failed to approve break regularization request.',
      500
    );
  }
}
