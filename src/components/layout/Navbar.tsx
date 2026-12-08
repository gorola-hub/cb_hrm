'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/components/providers/ThemeProvider';
import { Bell, ExternalLink, FileCheck2, Loader2, Menu, X } from 'lucide-react';
import { UserAvatarDropdown } from './UserAvatarDropdown';
import { EXCLUDED_LEAVE_APPLICANT_ROLES } from '@/lib/constants';
import { usePermissions } from '@/components/providers/PermissionProvider';

interface NavbarUser {
  id: string;
  name?: string | null;
  email?: string | null;
  alias?: string | null;
  role: {
    code: string;
    name: string;
  };
  designation?: {
    name: string;
  } | null;
}

interface NavbarProps {
  user: NavbarUser;
  permissions?: string[];
  initialPendingLeaveCount?: number;
  initialPendingRegularizationCount?: number;
}

const emptySubscribe = () => () => {};

export function BrandLogo() {
  const { theme } = useTheme();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isLight = isClient && theme === 'light';
  const logoSrc = isLight ? '/images/logo-light.png' : '/images/logo-dark.png';
  const topOffset = isLight ? '4px' : '0px';

  return (
    <div className="h-full flex items-center overflow-hidden shrink-0 py-1 pl-0">
      <Image
        src={logoSrc}
        alt="Capital Bridge Logistics"
        width={350}
        height={210}
        style={{
          position: 'relative',
          top: topOffset,
        }}
        priority
        className="h-[120px] sm:h-[140px] md:h-[165px] lg:h-[190px] xl:h-[210px] w-auto object-contain transition-all duration-200"
      />
    </div>
  );
}

export function Navbar({
  user,
  permissions,
  initialPendingLeaveCount,
  initialPendingRegularizationCount,
}: NavbarProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOpeningCrm, setIsOpeningCrm] = useState(false);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(initialPendingLeaveCount ?? 0);
  const [pendingRegularizationCount, setPendingRegularizationCount] = useState(
    initialPendingRegularizationCount ?? 0
  );

  useEffect(() => {
    if (initialPendingLeaveCount !== undefined) {
      setPendingLeaveCount(initialPendingLeaveCount);
    }
  }, [initialPendingLeaveCount]);

  useEffect(() => {
    if (initialPendingRegularizationCount !== undefined) {
      setPendingRegularizationCount(initialPendingRegularizationCount);
    }
  }, [initialPendingRegularizationCount]);
  const { permissions: contextPermissions } = usePermissions(user.role?.code);
  const grantedPermissions = permissions ?? contextPermissions;

  const canViewAttendance = grantedPermissions.includes('attendance:view-all');
  const canManageShifts = grantedPermissions.includes('shifts:manage');
  const canApproveLeaves = grantedPermissions.includes('leave:approve');
  const canEditRegularizations = grantedPermissions.includes('attendance:edit');
  const canViewRegularizationsPage =
    canEditRegularizations || grantedPermissions.includes('attendance:audit-log');
  const canViewLeavesAdminPage =
    canApproveLeaves ||
    grantedPermissions.includes('leave:manage-types') ||
    grantedPermissions.includes('leave:manage-balances') ||
    grantedPermissions.includes('leave:audit-log');

  const canApplyLeave = !EXCLUDED_LEAVE_APPLICANT_ROLES.includes(
    (user.role?.code?.toUpperCase() ?? '') as (typeof EXCLUDED_LEAVE_APPLICANT_ROLES)[number]
  );

  useEffect(() => {
    if (!canApproveLeaves && !canEditRegularizations) return;

    const refreshPendingCount = async () => {
      if (!canApproveLeaves) return;
      try {
        const res = await fetch('/api/admin/leaves?status=PENDING', { cache: 'no-store' });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setPendingLeaveCount(json.data.pendingCount ?? 0);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    const refreshPendingRegularizations = async () => {
      if (!canEditRegularizations) return;
      try {
        const [attRes, brkRes] = await Promise.all([
          fetch('/api/admin/regularizations?status=PENDING', { cache: 'no-store' }),
          fetch('/api/admin/break-regularizations?status=PENDING', { cache: 'no-store' }),
        ]);
        const attJson = attRes.ok ? await attRes.json().catch(() => null) : null;
        const brkJson = brkRes.ok ? await brkRes.json().catch(() => null) : null;
        const attCount =
          attJson?.success && attJson?.data ? Number(attJson.data.pendingCount ?? 0) : 0;
        const brkCount =
          brkJson?.success && brkJson?.data ? Number(brkJson.data.pendingCount ?? 0) : 0;
        if (attJson?.success || brkJson?.success) {
          setPendingRegularizationCount(attCount + brkCount);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    if (canApproveLeaves && initialPendingLeaveCount === undefined) {
      refreshPendingCount();
    }
    if (canEditRegularizations && initialPendingRegularizationCount === undefined) {
      refreshPendingRegularizations();
    }

    const silentRefresh = () => {
      if (document.visibilityState === 'visible') {
        refreshPendingCount();
        refreshPendingRegularizations();
      }
    };

    window.addEventListener('hrm:leaves-updated', refreshPendingCount);
    window.addEventListener('hrm:regularizations-updated', refreshPendingRegularizations);
    window.addEventListener('focus', silentRefresh);
    document.addEventListener('visibilitychange', silentRefresh);
    const interval = setInterval(silentRefresh, 15000);

    return () => {
      window.removeEventListener('hrm:leaves-updated', refreshPendingCount);
      window.removeEventListener('hrm:regularizations-updated', refreshPendingRegularizations);
      window.removeEventListener('focus', silentRefresh);
      document.removeEventListener('visibilitychange', silentRefresh);
      clearInterval(interval);
    };
  }, [
    canApproveLeaves,
    canEditRegularizations,
    initialPendingLeaveCount,
    initialPendingRegularizationCount,
  ]);

  const handleOpenCrm = async () => {
    if (isOpeningCrm) return;
    setIsOpeningCrm(true);

    try {
      const res = await fetch('/api/auth/sso/token');
      const data = await res.json();

      if (res.ok && data.success && data.ssoUrl) {
        window.open(data.ssoUrl, '_blank', 'noopener,noreferrer');
      } else {
        alert(data.error?.message || 'Failed to generate CRM SSO link. Please try again.');
      }
    } catch {
      alert('Network error connecting to SSO bridge.');
    } finally {
      setIsOpeningCrm(false);
    }
  };

  const visibleNavItems: Array<{
    href: string;
    label: string;
    icon?: 'bell' | 'reg';
    badgeCount?: number;
    badgeAriaLabel?: string;
  }> = [
    { href: '/dashboard', label: 'Dashboard' },
    ...(canApplyLeave ? [{ href: '/leaves', label: 'Leaves' }] : []),
    ...(canViewAttendance ? [{ href: '/admin/attendance', label: 'Attendance' }] : []),
    ...(canManageShifts ? [{ href: '/admin/shifts', label: 'Shifts' }] : []),
    ...(canViewLeavesAdminPage
      ? [
          {
            href: '/admin/leaves',
            label: 'Leave Approvals',
            icon: 'bell' as const,
            badgeCount: canApproveLeaves ? pendingLeaveCount : 0,
            badgeAriaLabel: `${pendingLeaveCount} pending leave requests`,
          },
        ]
      : []),
    ...(canViewRegularizationsPage
      ? [
          {
            href: '/admin/regularizations',
            label: 'Regularizations',
            icon: 'reg' as const,
            badgeCount: canEditRegularizations ? pendingRegularizationCount : 0,
            badgeAriaLabel: `${pendingRegularizationCount} pending regularization requests`,
          },
        ]
      : []),
  ];

  const isNavItemActive = (href: string) =>
    href === '/dashboard' ? pathname === '/dashboard' : Boolean(pathname?.startsWith(href));

  return (
    <header className="sticky top-0 z-50 w-full bg-background border-b border-border shadow-sm h-24 md:h-28 transition-colors duration-200">
      <div className="w-full h-full relative flex items-center justify-between">
        {/* Extreme Left: Brand Logo (Positioned at 0px margin, exactly matching CRM) */}
        <div className="h-full flex items-center shrink-0 pl-0">
          <Link href="/dashboard" className="h-full flex items-center pl-0">
            <BrandLogo />
          </Link>
        </div>

        {/* Page Nav Links (>= 1000px): Starts at 15% from left to align with page content, matching CRM */}
        <nav className="hidden min-[1000px]:flex items-center justify-start gap-1 lg:gap-2 absolute left-[15%] h-full">
          {visibleNavItems.map((item) => {
            const active = isNavItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-1.5 px-4 py-2 text-xs lg:text-sm tracking-wide rounded-full font-serif font-extrabold transition-all select-none shadow-md ${
                  active
                    ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                    : 'text-foreground hover:text-amber-700 dark:hover:text-[#ffd700]'
                }`}
              >
                {item.icon === 'bell' && <Bell className="w-3.5 h-3.5" />}
                {item.icon === 'reg' && <FileCheck2 className="w-3.5 h-3.5" />}
                <span>{item.label}</span>
                {item.badgeCount && item.badgeCount > 0 ? (
                  <span
                    aria-label={item.badgeAriaLabel}
                    className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold bg-[#ffd700] text-zinc-950"
                  >
                    {item.badgeCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Extreme Right: Open CRM Button, Profile Avatar Dropdown & Mobile Menu Trigger (< 1000px) */}
        <div className="flex items-center gap-3 shrink-0 pr-4 md:pr-6">
          <button
            onClick={handleOpenCrm}
            disabled={isOpeningCrm}
            className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 shadow-sm transition active:scale-95 cursor-pointer font-serif disabled:opacity-50"
            title="Open Capital Bridge CRM in new tab"
            aria-label="Open CRM"
          >
            {isOpeningCrm ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="hidden xs:inline">Opening CRM...</span>
              </>
            ) : (
              <>
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open CRM</span>
              </>
            )}
          </button>

          <div className="h-6 w-px bg-border" />

          {/* User Profile Avatar with Click Dropdown */}
          <UserAvatarDropdown user={user} />

          {/* Mobile Hamburger Trigger (< 1000px, Page Links Only) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Open menu"
            aria-expanded={mobileMenuOpen}
            className="min-[1000px]:hidden inline-flex items-center justify-center p-2 rounded-md text-foreground hover:bg-accent/20 focus:outline-none cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Responsive Hamburger Menu Drawer (< 1000px) */}
      {mobileMenuOpen && (
        <div
          data-testid="mobile-nav-drawer"
          className="min-[1000px]:hidden border-b border-border bg-card animate-in slide-in-from-top-2 duration-200"
        >
          <div className="px-6 pt-2 pb-4 space-y-2">
            {visibleNavItems.map((item) => {
              const active = isNavItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-4 py-2.5 text-base rounded-full font-serif transition-all ${
                    active
                      ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60 font-extrabold'
                      : 'text-foreground font-bold hover:bg-accent/20'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {item.icon === 'bell' && <Bell className="w-4 h-4" />}
                    {item.icon === 'reg' && <FileCheck2 className="w-4 h-4" />}
                    <span>{item.label}</span>
                  </span>
                  {item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      aria-label={item.badgeAriaLabel}
                      className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-xs font-mono font-bold bg-[#ffd700] text-zinc-950"
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
