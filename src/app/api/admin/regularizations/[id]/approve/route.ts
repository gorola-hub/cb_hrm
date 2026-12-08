import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse, requirePermission } from '@/lib/apiHelpers';
import { approveRegularizationRequest } from '@/service/regularization.service';

const approveSchema = z.object({
  requestedPunchIn: z.string().optional(),
  requestedPunchOut: z.string().optional(),
  status: z.enum(['P', 'HD', 'A', 'LV', 'WO']).optional(),
  adminNotes: z.string().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requirePermission('attendance:edit');
    if (response || !user) return response!;

    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse('VALIDATION_ERROR', 'Invalid regularization approval payload.', 400);
    }

    const result = await approveRegularizationRequest(id, user.id, parsed.data);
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
    return errorResponse('INTERNAL_ERROR', 'Failed to approve regularization request.', 500);
  }
}
