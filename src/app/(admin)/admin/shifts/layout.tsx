import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getUserPermissions } from '@/service/permission.service';

export default async function AdminShiftsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const permissions = await getUserPermissions(session.user.id);
  if (!permissions.includes('shifts:manage')) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}
