import { NextResponse } from 'next/server';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
];

function getAllowedOrigins(): string[] {
  const origins = new Set(DEFAULT_ALLOWED_ORIGINS);
  for (const rawUrl of [
    process.env.CRM_BASE_URL,
    process.env.NEXT_PUBLIC_CRM_URL,
    process.env.NEXTAUTH_URL,
  ]) {
    if (!rawUrl) continue;
    try {
      origins.add(new URL(rawUrl).origin);
    } catch {
      // Ignore malformed env URL
    }
  }
  return Array.from(origins);
}

export function getSafeRedirectUrl(targetUrl: string | null, defaultPath: string, requestOrigin: string): URL {
  if (!targetUrl) return new URL(defaultPath, requestOrigin);

  try {
    // Relative path (e.g., '/login')
    if (targetUrl.startsWith('/') && !targetUrl.startsWith('//')) {
      return new URL(targetUrl, requestOrigin);
    }

    const parsed = new URL(targetUrl);
    if (getAllowedOrigins().includes(parsed.origin)) {
      return parsed;
    }
  } catch {
    // Fall back to default path on error
  }

  return new URL(defaultPath, requestOrigin);
}

function getPublicOrigin(request: Request, reqUrl: URL): string {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();

  if (forwardedHost) {
    try {
      return new URL(`${forwardedProto || 'https'}://${forwardedHost}`).origin;
    } catch {
      // Fall through to NEXTAUTH_URL / reqUrl
    }
  }

  if (
    (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1' || reqUrl.hostname === '0.0.0.0') &&
    process.env.NEXTAUTH_URL
  ) {
    try {
      return new URL(process.env.NEXTAUTH_URL).origin;
    } catch {
      // Fall through to reqUrl.origin
    }
  }

  return reqUrl.origin;
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const publicOrigin = getPublicOrigin(request, reqUrl);
  const targetCallback = reqUrl.searchParams.get('callbackUrl');
  const redirectUrl = getSafeRedirectUrl(targetCallback, '/login', publicOrigin);

  const response = NextResponse.redirect(redirectUrl);
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const isSecure =
    process.env.NODE_ENV === 'production' ||
    forwardedProto === 'https' ||
    reqUrl.protocol === 'https:';

  const cookiesToClear = [
    'cb_hrm.session-token',
    '__Secure-cb_hrm.session-token',
    'cb_hrm.csrf-token',
    '__Host-cb_hrm.csrf-token',
    'cb_hrm.callback-url',
    'authjs.session-token',
    '__Secure-authjs.session-token',
  ];

  for (const name of cookiesToClear) {
    response.cookies.set({
      name,
      value: '',
      path: '/',
      maxAge: 0,
      expires: new Date(0),
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
    });
  }

  return response;
}

