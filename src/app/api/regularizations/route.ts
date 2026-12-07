import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse, requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import {
  getMyRegularizations,
  submitRegularizationRequest,
} from '@/service/regularization.service';

const submitSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedPunchIn: z.string().min(1),
  requestedPunchOut: z.string().min(1),
  reason: z.string().optional().default(''),
});

export async function GET() {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    const requests = await getMyRegularizations(user.id);
    return NextResponse.json({ success: true, requests }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load regularization requests.', 500);
  }
}

export async function POST(request: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    const body = await request.json().catch(() => null);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        'VALIDATION_ERROR',
        'Please provide a valid work date, punch-in time, and punch-out time.',
        400
      );
    }

    const result = await submitRegularizationRequest(user.id, parsed.data);
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json({ success: true, request: result.request }, { status: 201 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to submit regularization request.', 500);
  }
}
