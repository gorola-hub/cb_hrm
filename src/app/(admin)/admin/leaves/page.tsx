'use client';

import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AdminLeaveTable } from '@/components/leaves/AdminLeaveTable';
import { AdminLeaveTypesManager } from '@/components/leaves/AdminLeaveTypesManager';
import { AdminLeaveBalancesManager } from '@/components/leaves/AdminLeaveBalancesManager';
import { AdminAuditLogTable } from '@/components/admin/AdminAuditLogTable';
import { usePermissions } from '@/components/providers/PermissionProvider';

type AdminLeaveTab = 'requests' | 'types' | 'balances' | 'audit';

export default function AdminLeavesPage() {
  const { hasPermission } = usePermissions();
  const canApprove = hasPermission('leave:approve');
  const canManageTypes = hasPermission('leave:manage-types');
  const canManageBalances = hasPermission('leave:manage-balances');
  const canViewAudit = hasPermission('leave:audit-log');

  const tabs: Array<{ id: AdminLeaveTab; label: string }> = [
    ...(canApprove ? [{ id: 'requests' as const, label: 'Leave Requests' }] : []),
    ...(canManageTypes ? [{ id: 'types' as const, label: 'Leave Types' }] : []),
    ...(canManageBalances ? [{ id: 'balances' as const, label: 'Employee Balances' }] : []),
    ...(canViewAudit ? [{ id: 'audit' as const, label: 'Audit History' }] : []),
  ];

  const [selectedTab, setSelectedTab] = useState<AdminLeaveTab>('requests');
  const activeTab: AdminLeaveTab | null = tabs.some((t) => t.id === selectedTab)
    ? selectedTab
    : (tabs[0]?.id ?? null);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-amber-500 dark:text-[#ffd700]" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-serif">
              Leave Administration
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1 font-serif">
            Review leave requests, configure leave types, manage employee quotas, and inspect leave audit logs.
          </p>
        </div>

        {tabs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-secondary p-1 rounded-full border border-border">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTab(t.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                  activeTab === t.id
                    ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'requests' && canApprove && <AdminLeaveTable />}
      {activeTab === 'types' && canManageTypes && <AdminLeaveTypesManager />}
      {activeTab === 'balances' && canManageBalances && <AdminLeaveBalancesManager />}
      {activeTab === 'audit' && canViewAudit && <AdminAuditLogTable scope="LEAVE" />}
    </div>
  );
}
