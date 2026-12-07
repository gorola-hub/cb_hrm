import { NextResponse } from 'next/server';
import { requireAttendanceParticipantUser } from '@/lib/apiHelpers';
import { getTodayShiftState } from '@/service/attendance.service';

export async function GET() {
  try {
    const { user, response } = await requireAttendanceParticipantUser();
    if (response || !user) return response!;

    const state = await getTodayShiftState(user.id);
    return NextResponse.json({ success: true, ...state }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An error occurred while fetching shift status.',
        },
      },
      { status: 500 }
    );
  }
}

