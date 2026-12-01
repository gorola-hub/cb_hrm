import { describe, it, expect } from 'vitest';
import { GET, getSafeRedirectUrl } from '@/app/api/auth/slo/route';

describe('HRM Single Sign-Out (SLO) Route Handler & Edge Cases', () => {
  const origin = 'http://localhost:3001';

  it('clears all session cookies and redirects to /login by default', async () => {
    const req = new Request(`${origin}/api/auth/slo`);
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${origin}/login`);

    const setCookieHeaders = res.headers.getSetCookie();
    expect(setCookieHeaders.length).toBeGreaterThan(0);

    const clearedNames = setCookieHeaders.map((header) => header.split('=')[0]);
    expect(clearedNames).toContain('cb_hrm.session-token');
    expect(clearedNames).toContain('__Secure-cb_hrm.session-token');
    expect(clearedNames).toContain('authjs.session-token');

    // Confirm maxAge 0 / expired date on cookies
    expect(setCookieHeaders.some((h) => h.includes('Max-Age=0'))).toBe(true);
  });

  it('supports relative callbackUrl safely (e.g. /login?logged_out=true)', async () => {
    const req = new Request(`${origin}/api/auth/slo?callbackUrl=%2Flogin%3Flogged_out%3Dtrue`);
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${origin}/login?logged_out=true`);
  });

  it('allows trusted cross-origin callbackUrl to CRM (e.g. http://localhost:3000/api/auth/slo)', async () => {
    const crmTarget = 'http://localhost:3000/api/auth/slo';
    const req = new Request(`${origin}/api/auth/slo?callbackUrl=${encodeURIComponent(crmTarget)}`);
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(crmTarget);
  });

  it('blocks open redirect attacks and falls back to /login', async () => {
    const maliciousTarget = 'https://evil-phishing-site.com/steal-token';
    const req = new Request(`${origin}/api/auth/slo?callbackUrl=${encodeURIComponent(maliciousTarget)}`);
    const res = await GET(req);

    expect(res.status).toBe(307);
    // Malicious URL must NOT be in location header
    expect(res.headers.get('location')).toBe(`${origin}/login`);
  });

  it('handles malformed or garbage callbackUrl gracefully without crashing', () => {
    const safeUrl = getSafeRedirectUrl(':::not-a-valid-url:::', '/login', origin);
    expect(safeUrl.href).toBe(`${origin}/login`);
  });

  it('blocks protocol-relative URLs (e.g. //evil.com)', () => {
    const safeUrl = getSafeRedirectUrl('//evil.com/phish', '/login', origin);
    expect(safeUrl.href).toBe(`${origin}/login`);
  });

  it('allows configured production CRM_BASE_URL origin for callbackUrl while blocking untrusted domains', async () => {
    const prevCrmBaseUrl = process.env.CRM_BASE_URL;
    const prevPublicCrmUrl = process.env.NEXT_PUBLIC_CRM_URL;
    process.env.CRM_BASE_URL = 'https://crm.capitalbridgelogistics.com';
    process.env.NEXT_PUBLIC_CRM_URL = 'https://crm.capitalbridgelogistics.com';

    try {
      const prodTarget = 'https://crm.capitalbridgelogistics.com/api/auth/slo';
      const req = new Request(`${origin}/api/auth/slo?callbackUrl=${encodeURIComponent(prodTarget)}`);
      const res = await GET(req);

      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(prodTarget);

      const evilUrl = getSafeRedirectUrl('https://attacker.example.com/api/auth/slo', '/login', origin);
      expect(evilUrl.href).toBe(`${origin}/login`);
    } finally {
      if (prevCrmBaseUrl === undefined) delete process.env.CRM_BASE_URL;
      else process.env.CRM_BASE_URL = prevCrmBaseUrl;
      if (prevPublicCrmUrl === undefined) delete process.env.NEXT_PUBLIC_CRM_URL;
      else process.env.NEXT_PUBLIC_CRM_URL = prevPublicCrmUrl;
    }
  });

  it('uses public x-forwarded-host / NEXTAUTH_URL origin behind Railway reverse proxy instead of localhost:3001', async () => {
    const req = new Request('http://localhost:3001/api/auth/slo', {
      headers: {
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'hrm.capitalbridgelogistics.com',
      },
    });
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://hrm.capitalbridgelogistics.com/login');

    const prevNextAuthUrl = process.env.NEXTAUTH_URL;
    process.env.NEXTAUTH_URL = 'https://hrm.capitalbridgelogistics.com';
    try {
      const reqWithoutProxyHeaders = new Request('http://localhost:3001/api/auth/slo');
      const resFallback = await GET(reqWithoutProxyHeaders);
      expect(resFallback.status).toBe(307);
      expect(resFallback.headers.get('location')).toBe('https://hrm.capitalbridgelogistics.com/login');
    } finally {
      if (prevNextAuthUrl === undefined) delete process.env.NEXTAUTH_URL;
      else process.env.NEXTAUTH_URL = prevNextAuthUrl;
    }
  });
});

