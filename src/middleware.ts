import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';

const PROTECTED_PREFIXES = ['/dashboard', '/leaves', '/admin'];
const SECRET =
  process.env.NEXTAUTH_SECRET || 'development-secret-must-be-at-least-32-chars-long';

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/ip-blocked') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/health')
  ) {
    return NextResponse.next();
  }

  const token =
    (await getToken({
      req,
      secret: SECRET,
      cookieName: 'cb_hrm.session-token',
    })) ??
    (await getToken({
      req,
      secret: SECRET,
    }));

  if (isProtectedPath(pathname) && !token) {
    return NextResponse.redirect(new URL('/login', req.nextUrl.origin));
  }

  if (pathname === '/') {
    if (token) {
      return NextResponse.redirect(new URL('/dashboard', req.nextUrl.origin));
    }
    return NextResponse.redirect(new URL('/login', req.nextUrl.origin));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
