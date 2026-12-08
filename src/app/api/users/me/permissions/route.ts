import { NextResponse } from 'next/server';
import { errorResponse, requireAuthenticatedUser } from '@/lib/apiHelpers';
import { getUserPermissions } from '@/service/permission.service';

export async function GET() {
  try {
    const { user, response } = await requireAuthenticatedUser();
    if (response || !user) return response!;

    const permissions = await getUserPermissions(user.id);
    return NextResponse.json({ success: true, permissions }, { status: 200 });
  } catch {
    return errorResponse('INTERNAL_ERROR', 'Failed to load user permissions.', 500);
  }
}
