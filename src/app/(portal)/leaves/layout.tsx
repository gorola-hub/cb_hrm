import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { EXCLUDED_LEAVE_APPLICANT_ROLES } from '@/lib/constants';
import { getOwnerCrmRedirectUrl } from '@/service/sso.service';

export default async function LeavesLayout({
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

  const roleCode = session.user.role?.code?.toUpperCase() ?? '';
  if (
    EXCLUDED_LEAVE_APPLICANT_ROLES.includes(
      roleCode as (typeof EXCLUDED_LEAVE_APPLICANT_ROLES)[number]
    )
  ) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}

