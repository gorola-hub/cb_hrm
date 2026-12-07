import { NextResponse } from 'next/server';
import { requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import { punchIn } from '@/service/attendance.service';

export async function POST(req?: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    let punchTime: Date | undefined;
    if (req && process.env.NODE_ENV !== 'production') {
      try {
        const body = await req.json();
        if (body?.timestamp) {
          punchTime = new Date(body.timestamp);
        }
      } catch {
        // No body
      }
    }

    const result = await punchIn(user.id, punchTime);
    if (!result.success) {
      const status = result.error.code === 'ATT_ALREADY_PUNCHED_IN' ? 409 : 400;
      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An error occurred while processing punch-in.',
        },
      },
      { status: 500 }
    );
  }
}
