import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse, requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import {
  getMyBreakRegularizations,
  submitBreakRegularizationRequest,
} from '@/service/breakRegularization.service';

const submitSchema = z.object({
  attendanceRecordId: z.string().min(1),
  breakRecordId: z.string().min(1).nullable().optional(),
  action: z.enum(['ADD', 'EDIT', 'DELETE']),
  requestedBreakStart: z.string().nullable().optional(),
  requestedBreakEnd: z.string().nullable().optional(),
  reason: z.string(),
});

export async function GET(request: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser(request.headers);
    if (response || !user) return response!;

    const requests = await getMyBreakRegularizations(user.id);
    return NextResponse.json({ success: true, requests }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load break regularization requests.', 500);
  }
}

export async function POST(request: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser(request.headers);
    if (response || !user) return response!;

    const body = await request.json().catch(() => null);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        'VALIDATION_ERROR',
        'Invalid break regularization request payload.',
        400
      );
    }

    const result = await submitBreakRegularizationRequest(user.id, parsed.data);
    if (!result.success) {
      return errorResponse(result.error.code, result.error.message, result.error.status ?? 400);
    }

    return NextResponse.json({ success: true, request: result.request }, { status: 201 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to submit break regularization request.', 500);
  }
}
