import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getClientIp } from '@/lib/ipUtils';
import { isAccessAllowedFromIp } from '@/service/ipRestriction.service';
import { Navbar } from '@/components/layout/Navbar';
import { SessionSyncProvider } from '@/components/providers/SessionSyncProvider';
import { LenisProvider } from '@/components/providers/LenisProvider';
import { PermissionsProvider } from '@/components/providers/PermissionProvider';
import { getPendingLeaveCount } from '@/service/leave.service';
import { getPendingRegularizationCount } from '@/service/regularization.service';
import { getOwnerCrmRedirectUrl } from '@/service/sso.service';
import {
  getUserPermissions,
  HRM_ADMIN_PERMISSIONS,
  HrmPermissionCode,
} from '@/service/permission.service';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  const ownerRedirect = getOwnerCrmRedirectUrl(session.user);
  if (ownerRedirect) {
    redirect(ownerRedirect);
  }

  const clientIp = getClientIp(await headers());
  const ipPermitted = await isAccessAllowedFromIp(session.user.id, clientIp);
  if (!ipPermitted) {
    redirect(`/ip-blocked?ip=${encodeURIComponent(clientIp)}`);
  }

  const permissions = await getUserPermissions(session.user.id);
  const hasAdminAccess = permissions.some((p) =>
    HRM_ADMIN_PERMISSIONS.includes(p as HrmPermissionCode)
  );
  if (!hasAdminAccess) {
    redirect('/dashboard');
  }

  const [pendingLeaveCount, pendingRegularizationCount] = await Promise.all([
    permissions.includes('leave:approve') ? getPendingLeaveCount() : Promise.resolve(0),
    permissions.includes('attendance:edit') ? getPendingRegularizationCount() : Promise.resolve(0),
  ]);

  return (
    <LenisProvider>
      <SessionSyncProvider>
        <PermissionsProvider permissions={permissions}>
          <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors duration-200">
            <Navbar
              user={session.user}
              permissions={permissions}
              initialPendingLeaveCount={pendingLeaveCount}
              initialPendingRegularizationCount={pendingRegularizationCount}
            />
            <main className="flex-1 w-full px-[5%] md:px-[15%] py-6 md:py-8 space-y-8">
              {children}
            </main>
          </div>
        </PermissionsProvider>
      </SessionSyncProvider>
    </LenisProvider>
  );
}

