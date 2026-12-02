import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

let mockSessionUser: {
  id: string;
  email: string;
  name?: string;
  role: { code: string; name: string };
} | null = null;

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock('@/lib/auth', () => ({
  auth: () => Promise.resolve(mockSessionUser ? { user: mockSessionUser } : null),
}));

vi.mock('@/service/leave.service', () => ({
  getPendingLeaveCount: () => Promise.resolve(0),
}));

import { getOwnerCrmRedirectUrl } from '@/service/sso.service';
import HomePage from '@/app/page';
import LoginPage from '@/app/login/page';
import PortalLayout from '@/app/(portal)/layout';
import LeavesLayout from '@/app/(portal)/leaves/layout';

describe('Owner Straight-to-CRM Redirect & Role Leaves Page Guards', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    process.env.CRM_BASE_URL = 'https://crm.capitalbridgelogistics.com';
  });

  it('getOwnerCrmRedirectUrl returns signed CRM SSO URL strictly for OWNER role', () => {
    const ownerUrl = getOwnerCrmRedirectUrl({
      id: 'usr_owner_1',
      email: 'owner@capitalbridgelogistics.com',
      role: { code: 'OWNER' },
    });
    expect(ownerUrl).not.toBeNull();
    expect(ownerUrl).toContain('https://crm.capitalbridgelogistics.com/api/auth/sso?token=');

    expect(
      getOwnerCrmRedirectUrl({
        id: 'usr_admin_1',
        email: 'admin@capitalbridgelogistics.com',
        role: { code: 'ADMIN' },
      })
    ).toBeNull();

    expect(
      getOwnerCrmRedirectUrl({
        id: 'usr_broker_1',
        email: 'broker@capitalbridgelogistics.com',
        role: { code: 'BROKER' },
      })
    ).toBeNull();
  });

  it('HomePage, LoginPage, PortalLayout, and LeavesLayout redirect OWNER straight to CRM SSO URL', async () => {
    mockSessionUser = {
      id: 'usr_owner_1',
      email: 'owner@capitalbridgelogistics.com',
      name: 'Company Owner',
      role: { code: 'OWNER', name: 'Owner' },
    };

    await expect(HomePage()).rejects.toThrow(
      /NEXT_REDIRECT:https:\/\/crm\.capitalbridgelogistics\.com\/api\/auth\/sso\?token=/
    );
    await expect(LoginPage()).rejects.toThrow(
      /NEXT_REDIRECT:https:\/\/crm\.capitalbridgelogistics\.com\/api\/auth\/sso\?token=/
    );
    await expect(PortalLayout({ children: null })).rejects.toThrow(
      /NEXT_REDIRECT:https:\/\/crm\.capitalbridgelogistics\.com\/api\/auth\/sso\?token=/
    );
    await expect(LeavesLayout({ children: null })).rejects.toThrow(
      /NEXT_REDIRECT:https:\/\/crm\.capitalbridgelogistics\.com\/api\/auth\/sso\?token=/
    );
  });

  it('LeavesLayout redirects ADMIN away from /leaves to /dashboard while allowing BROKER', async () => {
    mockSessionUser = {
      id: 'usr_admin_1',
      email: 'admin@capitalbridgelogistics.com',
      name: 'Admin User',
      role: { code: 'ADMIN', name: 'Admin' },
    };
    await expect(LeavesLayout({ children: null })).rejects.toThrow('NEXT_REDIRECT:/dashboard');

    mockSessionUser = {
      id: 'usr_broker_1',
      email: 'broker@capitalbridgelogistics.com',
      name: 'Broker User',
      role: { code: 'BROKER', name: 'Broker' },
    };
    const res = await LeavesLayout({ children: 'ok' as unknown as React.ReactNode });
    expect(res).toBeDefined();
  });
});

