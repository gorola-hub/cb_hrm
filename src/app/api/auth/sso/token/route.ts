import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/apiHelpers';
import { generateSsoToken, getSsoBridgeUrl } from '@/service/sso.service';

export async function GET(request?: Request) {
  try {
    const { user, response } = await requireAuthenticatedUser(request?.headers);
    if (response || !user) {
      return response!;
    }

    if (!user.email) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'AUTH_UNAUTHORIZED',
            message: 'You must be signed in to access the CRM bridge.',
          },
        },
        { status: 401 }
      );
    }

    const userPayload = {
      id: user.id,
      email: user.email,
    };

    const token = generateSsoToken(userPayload);
    const ssoUrl = getSsoBridgeUrl(userPayload);

    return NextResponse.json(
      {
        success: true,
        ssoUrl,
        token,
      },
      { status: 200 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate SSO token';
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message,
        },
      },
      { status: 500 }
    );
  }
}
