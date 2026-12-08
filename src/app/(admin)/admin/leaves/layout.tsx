import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getUserPermissions } from '@/service/permission.service';

const LEAVE_ADMIN_PERMS = [
  'leave:approve',
  'leave:manage-types',
  'leave:manage-balances',
  'leave:audit-log',
];

export default async function AdminLeavesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const permissions = await getUserPermissions(session.user.id);
  if (!LEAVE_ADMIN_PERMS.some((p) => permissions.includes(p))) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}
