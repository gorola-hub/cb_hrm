import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getOwnerCrmRedirectUrl } from '@/service/sso.service';

export default async function HomePage() {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  const ownerRedirect = getOwnerCrmRedirectUrl(session.user);
  if (ownerRedirect) {
    redirect(ownerRedirect);
  }

  redirect('/dashboard');
}

