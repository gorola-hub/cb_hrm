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

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const targetCallback = reqUrl.searchParams.get('callbackUrl');
  const redirectUrl = getSafeRedirectUrl(targetCallback, '/login', reqUrl.origin);

  const response = NextResponse.redirect(redirectUrl);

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
      secure: process.env.NODE_ENV === 'production',
    });
  }

  return response;
}

