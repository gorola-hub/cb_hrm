import { NextResponse } from 'next/server';
import { requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import { startBreak } from '@/service/break.service';

export async function POST(req?: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    let breakTime: Date | undefined;
    if (req && process.env.NODE_ENV !== 'production') {
      try {
        const body = await req.json();
        if (body?.timestamp) {
          breakTime = new Date(body.timestamp);
        }
      } catch {
        // No body
      }
    }

    const result = await startBreak(user.id, breakTime);
    if (!result.success) {
      const status = result.error.code === 'BRK_ALREADY_ON_BREAK' ? 409 : 400;
      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An error occurred while starting break.',
        },
      },
      { status: 500 }
    );
  }
}

