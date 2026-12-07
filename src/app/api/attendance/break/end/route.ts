import { NextResponse } from 'next/server';
import { requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import { endBreak } from '@/service/break.service';

export async function POST(req?: Request) {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    let resumeTime: Date | undefined;
    if (req && process.env.NODE_ENV !== 'production') {
      try {
        const body = await req.json();
        if (body?.timestamp) {
          resumeTime = new Date(body.timestamp);
        }
      } catch {
        // No body
      }
    }

    const result = await endBreak(user.id, resumeTime);
    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An error occurred while ending break.',
        },
      },
      { status: 500 }
    );
  }
}

