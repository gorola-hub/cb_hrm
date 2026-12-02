import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getOwnerCrmRedirectUrl } from '@/service/sso.service';
import { LoginForm } from '@/components/auth/LoginForm';

export default async function LoginPage() {
  const session = await auth();
  const ownerRedirect = getOwnerCrmRedirectUrl(session?.user);
  if (ownerRedirect) {
    redirect(ownerRedirect);
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white flex flex-col justify-center items-center p-4">
      <Suspense fallback={<div className="text-[#888888] text-sm">Loading login...</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
