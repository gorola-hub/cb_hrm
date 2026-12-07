import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getClientIp } from '@/lib/ipUtils';
import { isAccessAllowedFromIp } from '@/service/ipRestriction.service';
import { Navbar } from '@/components/layout/Navbar';
import { SessionSyncProvider } from '@/components/providers/SessionSyncProvider';
import { LenisProvider } from '@/components/providers/LenisProvider';
import { getPendingLeaveCount } from '@/service/leave.service';
import { getPendingRegularizationCount } from '@/service/regularization.service';
import { getOwnerCrmRedirectUrl } from '@/service/sso.service';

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

  if (session.user.role?.code !== 'ADMIN') {
    redirect('/dashboard');
  }

  const clientIp = getClientIp(await headers());
  const ipPermitted = await isAccessAllowedFromIp(session.user.id, clientIp);
  if (!ipPermitted) {
    redirect(`/ip-blocked?ip=${encodeURIComponent(clientIp)}`);
  }

  const [pendingLeaveCount, pendingRegularizationCount] = await Promise.all([
    getPendingLeaveCount(),
    getPendingRegularizationCount(),
  ]);

  return (
    <LenisProvider>
      <SessionSyncProvider>
        <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors duration-200">
          <Navbar
            user={session.user}
            initialPendingLeaveCount={pendingLeaveCount}
            initialPendingRegularizationCount={pendingRegularizationCount}
          />
          <main className="flex-1 w-full px-[5%] md:px-[15%] py-6 md:py-8 space-y-8">
            {children}
          </main>
        </div>
      </SessionSyncProvider>
    </LenisProvider>
  );
}

