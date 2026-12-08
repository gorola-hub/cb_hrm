'use client';

import { useState } from 'react';
import { Coffee, FileCheck2 } from 'lucide-react';
import { AdminRegularizationTable } from '@/components/admin/AdminRegularizationTable';
import { AdminBreakRegularizationTable } from '@/components/admin/AdminBreakRegularizationTable';
import { AdminAuditLogTable } from '@/components/admin/AdminAuditLogTable';
import { usePermissions } from '@/components/providers/PermissionProvider';

type RegularizationsTab = 'REQUESTS' | 'AUDIT';

export default function AdminRegularizationsPage() {
  const { hasPermission } = usePermissions();
  const canEditRegularizations = hasPermission('attendance:edit');
  const canViewAudit = hasPermission('attendance:audit-log');

  const availableTabs: RegularizationsTab[] = [
    ...(canEditRegularizations ? (['REQUESTS'] as const) : []),
    ...(canViewAudit ? (['AUDIT'] as const) : []),
  ];

  const [selectedTab, setSelectedTab] = useState<RegularizationsTab>('REQUESTS');
  const activeTab: RegularizationsTab | null = availableTabs.includes(selectedTab)
    ? selectedTab
    : (availableTabs[0] ?? null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground font-serif">
            Attendance &amp; Break Regularizations
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review attendance punch and break interval regularizations side-by-side, or inspect
            the immutable field-level change ledger.
          </p>
        </div>

        {availableTabs.length > 0 && (
          <div
            role="tablist"
            aria-label="Regularization sections"
            className="inline-flex items-center gap-1.5 bg-secondary p-1 rounded-full border border-border self-start sm:self-auto"
          >
            {canEditRegularizations && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'REQUESTS'}
                onClick={() => setSelectedTab('REQUESTS')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                  activeTab === 'REQUESTS'
                    ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Regularization Requests
              </button>
            )}
            {canViewAudit && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'AUDIT'}
                onClick={() => setSelectedTab('AUDIT')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                  activeTab === 'AUDIT'
                    ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Audit History
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'REQUESTS' && canEditRegularizations && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <section aria-label="Attendance Regularizations" className="space-y-3 min-w-0">
            <div className="flex items-center gap-2 pb-1 border-b border-border/70">
              <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-bold text-foreground font-serif">
                Attendance Regularizations
              </h2>
            </div>
            <AdminRegularizationTable columns={1} />
          </section>

          <section aria-label="Break Regularizations" className="space-y-3 min-w-0">
            <div className="flex items-center gap-2 pb-1 border-b border-border/70">
              <Coffee className="w-4 h-4 text-amber-600 dark:text-[#ffd700]" />
              <h2 className="text-base font-bold text-foreground font-serif">
                Break Regularizations
              </h2>
            </div>
            <AdminBreakRegularizationTable columns={1} />
          </section>
        </div>
      )}

      {activeTab === 'AUDIT' && canViewAudit && <AdminAuditLogTable scope="ATTENDANCE" />}
    </div>
  );
}
