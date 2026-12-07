'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';

function IpBlockedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clientIp = searchParams.get('ip') || 'Unknown';

  const handleSignOut = async () => {
    try {
      await signOut({ redirect: false });
    } catch {
      // Fall back to direct navigation to login
    }
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="max-w-md w-full p-8 rounded-2xl bg-card border border-rose-500/30 shadow-2xl space-y-6 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-500">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-foreground tracking-tight flex items-center justify-center gap-2 font-serif">
            <Lock className="w-5 h-5 text-rose-500" />
            <span>Access Restricted — IP Not Whitelisted</span>
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your current IP address (
            <span className="font-mono font-bold text-foreground bg-secondary px-2 py-0.5 rounded">
              {clientIp}
            </span>
            ) is not authorized for Capital Bridge HRM access.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-secondary/50 border border-border text-left space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
            Why am I seeing this?
          </span>
          <p className="text-xs text-muted-foreground">
            Capital Bridge Logistics enforces office IP whitelisting managed in the CRM. If you are working remotely or from a new network, contact your Administrator to whitelist your IP or grant remote access permission.
          </p>
        </div>

        <div className="pt-2 border-t border-border/50">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out & Return to Login</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function IpBlockedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
          Checking access status...
        </div>
      }
    >
      <IpBlockedContent />
    </Suspense>
  );
}
