'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Loader2, RefreshCw, Search } from 'lucide-react';
import { extractApiErrorMessage } from '@/lib/apiError';

type AuditScope = 'ATTENDANCE' | 'LEAVE' | 'ALL';
type CategoryFilter = 'ALL' | 'ATTENDANCE' | 'BREAK' | 'LEAVE' | 'LEAVE_BALANCE';

const SCOPE_CATEGORIES: Record<AuditScope, readonly CategoryFilter[]> = {
  ATTENDANCE: ['ALL', 'ATTENDANCE', 'BREAK'],
  LEAVE: ['ALL', 'LEAVE', 'LEAVE_BALANCE'],
  ALL: ['ALL', 'ATTENDANCE', 'BREAK', 'LEAVE', 'LEAVE_BALANCE'],
};

export interface AuditLedgerRow {
  id: string;
  category: string;
  source: string;
  changedByRole: string | null;
  workDate?: string | null;
  fieldChanged: string;
  oldValue: string | null;
  newValue: string | null;
  reason: string;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
    alias?: string | null;
    role?: { code: string; name: string } | null;
  };
  employee: {
    id: string;
    name: string;
    email: string;
    alias?: string | null;
    empId?: string | null;
  } | null;
  attendanceRecord?: {
    id: string;
    workDate: string;
    status: string;
  } | null;
}

const CATEGORY_BADGE: Record<string, string> = {
  ATTENDANCE: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30',
  BREAK: 'bg-amber-500/15 text-amber-700 dark:text-[#ffd700] border-amber-500/30',
  LEAVE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  LEAVE_BALANCE: 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30',
};

export function AdminAuditLogTable({ scope = 'ATTENDANCE' }: { scope?: AuditScope }) {
  const categoryOptions = SCOPE_CATEGORIES[scope];
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [workDate, setWorkDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [logs, setLogs] = useState<AuditLedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (category !== 'ALL') {
        params.set('category', category);
      } else if (scope === 'LEAVE') {
        params.set('category', 'LEAVE_ALL');
      } else if (scope === 'ATTENDANCE') {
        params.set('category', 'ATTENDANCE_ALL');
      }
      if (workDate) {
        params.set('workDate', workDate);
      }
      const query = params.toString();
      const res = await fetch(`/api/admin/audit-logs${query ? `?${query}` : ''}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setLogs(json.logs ?? []);
      } else {
        setError(extractApiErrorMessage(json.error, 'Failed to load audit logs'));
      }
    } catch {
      setError('Network error while loading audit logs');
    } finally {
      setLoading(false);
    }
  }, [category, scope, workDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((row) => {
      const empName = `${row.employee?.alias ?? ''} ${row.employee?.name ?? ''}`.toLowerCase();
      const actorName = `${row.actor.alias ?? ''} ${row.actor.name}`.toLowerCase();
      const shiftDate = row.workDate || row.attendanceRecord?.workDate || '';
      return (
        empName.includes(q) ||
        actorName.includes(q) ||
        row.fieldChanged.toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        shiftDate.includes(q)
      );
    });
  }, [logs, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Audit category filter"
            className="flex items-center gap-1 bg-secondary p-1 rounded-full border border-border"
          >
            {categoryOptions.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                  category === cat
                    ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <input
            type="date"
            aria-label="Filter by work date"
            value={workDate}
            onChange={(e) => setWorkDate(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-mono text-foreground"
          />

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search audit history"
              placeholder="Search employee, actor, field..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-xl border border-border bg-card pl-8 pr-3 py-1.5 text-xs text-foreground w-56"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {loading && filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading regularization audit history...
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-2">
          <History className="w-8 h-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">
            No audit history records match your current filters
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-x-auto shadow-sm">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground font-serif">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Changed By</th>
                <th className="py-3 px-4">Field Changed</th>
                <th className="py-3 px-4">Original Value</th>
                <th className="py-3 px-4">New Value</th>
                <th className="py-3 px-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filteredLogs.map((row) => {
                const actorDisplay = row.actor.alias || row.actor.name;
                const roleDisplay = row.changedByRole || row.actor.role?.code || 'ADMIN';
                const empDisplay = row.employee?.alias || row.employee?.name || 'System';
                const shiftDate = row.workDate || row.attendanceRecord?.workDate;
                const isRejection =
                  row.source === 'REQUEST_REJECTION' || row.newValue === 'REJECTED';
                return (
                  <tr key={row.id} className="hover:bg-secondary/30 transition">
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-muted-foreground">
                      <div>{new Date(row.createdAt).toLocaleString()}</div>
                      {shiftDate && (
                        <div className="text-[10px]">Shift: {shiftDate}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-foreground whitespace-nowrap">
                      {empDisplay}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          CATEGORY_BADGE[row.category] ?? CATEGORY_BADGE.ATTENDANCE
                        }`}
                      >
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-foreground">{actorDisplay}</span>{' '}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-secondary border border-border text-muted-foreground">
                        {roleDisplay}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-foreground whitespace-nowrap">
                      {row.fieldChanged}
                    </td>
                    <td className="py-3 px-4 font-mono text-rose-700 dark:text-rose-400">
                      {row.oldValue ?? 'None'}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono ${
                        isRejection
                          ? 'text-rose-700 dark:text-rose-400 font-bold'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {row.newValue ?? 'None'}
                    </td>
                    <td className="py-3 px-4 text-foreground/90 max-w-xs">{row.reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
