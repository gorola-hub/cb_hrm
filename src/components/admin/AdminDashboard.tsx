'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CalendarClock,
  CalendarOff,
  Clock,
  Coffee,
  FileCheck2,
  LayoutDashboard,
  RefreshCw,
  Timer,
  UserCheck,
  Users,
} from 'lucide-react';
import { LiveClock } from '@/components/attendance/LiveClock';
import { AttendanceDonutChart } from '@/components/admin/AttendanceDonutChart';
import { computeSpanSeconds, formatISTTime, formatSecondsAsDuration } from '@/lib/dateUtils';
import { extractApiErrorMessage } from '@/lib/apiError';
import { usePermissions } from '@/components/providers/PermissionProvider';

interface DashboardKpis {
  totalEmployees: number;
  workingCount?: number;
  onShiftCount: number;
  presentTodayCount?: number;
  onBreakCount: number;
  lateCount: number;
  onLeaveCount: number;
  staleCount: number;
  completedCount: number;
  offlineCount: number;
}

interface RoleOption {
  code: string;
  name: string;
}

interface OnShiftAliasItem {
  userId: string;
  alias: string;
  liveState: string;
  status: string;
}

interface OnBreakEntry {
  userId: string;
  alias: string;
  breakStart: string;
}

interface TotalBreakSummaryItem {
  userId: string;
  alias: string;
  breakCount: number;
  completedBreakMinutes: number;
  completedBreakSeconds?: number;
  activeBreakStart: string | null;
}

interface PendingLeavePreviewItem {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  leaveType: { code: string; name: string };
  user: { id: string; name: string; alias: string | null };
}

interface PendingRegularizationPreviewItem {
  id: string;
  kind?: 'ATTENDANCE' | 'BREAK';
  action?: 'ADD' | 'EDIT' | 'DELETE' | null;
  workDate: string;
  requestedPunchIn: string | null;
  requestedPunchOut: string | null;
  requestedBreakStart?: string | null;
  requestedBreakEnd?: string | null;
  reason: string;
  user: { id: string; name: string; alias: string | null };
}

interface PresentTodayEntry {
  userId: string;
  alias: string;
  liveState: string;
  status: string;
  firstPunchIn: string;
  lastPunchOut: string | null;
  netWorkMinutes: number;
  completedBreakSeconds?: number;
  activeBreakStart?: string | null;
}

interface AdminDashboardData {
  workDate: string;
  isWeekend: boolean;
  kpis: DashboardKpis | null;
  filtersMeta?: {
    roles?: RoleOption[];
  } | null;
  donut: {
    totalActive: number;
    presentCount: number;
    onLeaveCount: number;
    absentCount: number;
    weekOffCount: number;
  } | null;
  currentlyWorkingAliases?: OnShiftAliasItem[];
  onShiftAliases: OnShiftAliasItem[];
  presentTodayEntries?: PresentTodayEntry[];
  onBreakEntries: OnBreakEntry[];
  totalBreaksSummary: TotalBreakSummaryItem[];
  pendingLeavesPreview: PendingLeavePreviewItem[];
  pendingLeaveCount: number;
  pendingRegularizationsPreview: PendingRegularizationPreviewItem[];
  pendingRegularizationCount: number;
}

function getPresentStatusMeta(liveState: string, status: string) {
  if (liveState === 'WORKING') {
    return {
      label: 'Working',
      className:
        'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
    };
  }
  if (liveState === 'ON_BREAK') {
    return {
      label: 'On Break',
      className: 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-[#ffd700]',
    };
  }
  if (liveState === 'ANOMALY_STALE' || status === 'ANOMALY_STALE') {
    return {
      label: 'Stale',
      className: 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-400',
    };
  }
  if (status === 'HD') {
    return {
      label: 'Half Day',
      className: 'border-orange-500/30 bg-orange-500/15 text-orange-700 dark:text-orange-400',
    };
  }
  return {
    label: 'Punched Out',
    className: 'border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  };
}

function computePresentShiftSeconds(row: PresentTodayEntry, nowMs: number): number {
  if (row.liveState === 'ANOMALY_STALE' && !row.lastPunchOut) {
    return Math.max(0, Math.round((row.netWorkMinutes || 0) * 60));
  }
  const baseBreakSecs = row.completedBreakSeconds ?? 0;
  const activeBreakExtra = row.activeBreakStart
    ? Math.max(0, Math.floor((nowMs - new Date(row.activeBreakStart).getTime()) / 1000))
    : 0;

  if (!row.lastPunchOut) {
    const grossSecs = computeSpanSeconds(row.firstPunchIn, null, undefined, nowMs);
    return Math.max(0, grossSecs - (baseBreakSecs + activeBreakExtra));
  }

  const grossSecs = computeSpanSeconds(row.firstPunchIn, row.lastPunchOut);
  return Math.max(0, grossSecs - baseBreakSecs);
}

function formatLiveSeconds(startIso: string, nowMs: number): string {
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs)) return '0s';
  return formatSecondsAsDuration(Math.max(0, Math.floor((nowMs - startMs) / 1000)));
}

export function AdminDashboard() {
  const { hasPermission } = usePermissions();
  const canViewAtt = hasPermission('attendance:view-all');
  const canEditReg = hasPermission('attendance:edit');
  const canApproveLeaves = hasPermission('leave:approve');

  const [explicitDate, setExplicitDate] = useState<string | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['BROKER']);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchDashboard = useCallback(
    async (silent: boolean = false) => {
      try {
        if (!silent) {
          setLoading(true);
        }
        setError(null);
        const params = new URLSearchParams();
        if (explicitDate) params.set('date', explicitDate);
        params.set('roleCodes', selectedRoles.join(','));

        const res = await fetch(`/api/admin/dashboard?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setData(json.data);
        } else {
          setError(extractApiErrorMessage(json.error, 'Failed to load admin dashboard'));
        }
      } catch {
        if (!silent) {
          setError('Network error while loading admin dashboard');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [explicitDate, selectedRoles]
  );

  useEffect(() => {
    fetchDashboard(false);

    const silentRefresh = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboard(true);
      }
    };

    const poll = setInterval(silentRefresh, 3000);
    window.addEventListener('focus', silentRefresh);
    document.addEventListener('visibilitychange', silentRefresh);

    return () => {
      clearInterval(poll);
      window.removeEventListener('focus', silentRefresh);
      document.removeEventListener('visibilitychange', silentRefresh);
    };
  }, [fetchDashboard]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const toggleRole = (code: string) => {
    setSelectedRoles((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const roles: RoleOption[] =
    data?.filtersMeta?.roles && data.filtersMeta.roles.length > 0
      ? data.filtersMeta.roles
      : [
          { code: 'BROKER', name: 'Broker' },
          { code: 'ACCOUNTANT', name: 'Accountant' },
        ];

  const kpis = data?.kpis;
  const donut = data?.donut ?? {
    totalActive: 0,
    presentCount: 0,
    onLeaveCount: 0,
    absentCount: 0,
    weekOffCount: 0,
  };

  const workingAliases = data?.currentlyWorkingAliases ?? data?.onShiftAliases ?? [];
  const presentTodayEntries = data?.presentTodayEntries ?? [];

  const kpiCards = [
    {
      label: 'Working',
      value: kpis?.workingCount ?? workingAliases.length,
      icon: Activity,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'On Break',
      value: kpis?.onBreakCount ?? 0,
      icon: Coffee,
      accent: 'text-amber-600 dark:text-[#ffd700]',
    },
    {
      label: 'Late Today',
      value: kpis?.lateCount ?? 0,
      icon: Clock,
      accent: 'text-orange-600 dark:text-orange-400',
    },
    {
      label: 'On Leave',
      value: kpis?.onLeaveCount ?? 0,
      icon: CalendarOff,
      accent: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Present Today',
      value: kpis?.presentTodayCount ?? presentTodayEntries.length,
      icon: UserCheck,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Absent',
      value: kpis?.offlineCount ?? 0,
      icon: Users,
      accent: 'text-zinc-600 dark:text-zinc-400',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="w-6 h-6 text-amber-500 dark:text-[#ffd700]" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground font-serif">
              Admin Operations Dashboard
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1 font-serif">
            Live attendance overview, break monitoring, and pending leave & regularization queues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <LiveClock />
          {canViewAtt && (
            <>
              <div className="flex items-center gap-1.5 bg-secondary p-1 rounded-full border border-border">
                {roles.map((r) => {
                  const active = selectedRoles.includes(r.code);
                  return (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => toggleRole(r.code)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                        active
                          ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>

              <input
                type="date"
                aria-label="Operational date"
                value={explicitDate ?? data?.workDate ?? ''}
                onChange={(e) => setExplicitDate(e.target.value || null)}
                className="px-3 py-1.5 rounded-xl border border-border bg-card text-xs font-mono text-foreground"
              />
            </>
          )}

          <button
            type="button"
            onClick={() => fetchDashboard(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {canViewAtt && (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground font-serif">
                      {card.label}
                    </span>
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                  <div className="text-2xl font-bold font-mono text-foreground">
                    {card.value}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Main Analytics Grid: Donut + On Shift + Currently on Breaks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Attendance Distribution Donut Chart */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
              Attendance Distribution
            </h2>
            {data?.workDate && (
              <span className="text-xs font-mono text-muted-foreground">{data.workDate}</span>
            )}
          </div>
          <AttendanceDonutChart
            totalActive={donut.totalActive}
            presentCount={donut.presentCount}
            onLeaveCount={donut.onLeaveCount}
            absentCount={donut.absentCount}
            weekOffCount={donut.weekOffCount}
          />
        </div>

        {/* Currently Working Card (Strictly WORKING — excludes On Break & Punched Out) */}
        <div
          data-testid="currently-working-card"
          className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                Currently Working
              </h2>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              {workingAliases.length}
            </span>
          </div>

          {!data || workingAliases.length === 0 ? (
            <p className="text-xs text-muted-foreground my-auto text-center py-6">
              No employees are currently working.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 content-start">
              {workingAliases.map((emp) => (
                <span
                  key={emp.userId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                >
                  <span>{emp.alias}</span>
                  {emp.status === 'HD' && (
                    <span className="text-[10px] font-mono opacity-80">HD</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Currently on Breaks Card */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Coffee className="w-4 h-4 text-amber-500 dark:text-[#ffd700]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                Currently on Breaks
              </h2>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-[#ffd700]">
              {data?.onBreakEntries.length ?? 0}
            </span>
          </div>

          {!data || data.onBreakEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground my-auto text-center py-6">
              No one is currently on a break.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {data.onBreakEntries.map((entry) => (
                <li
                  key={entry.userId}
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5"
                >
                  <span className="text-sm font-semibold text-foreground">{entry.alias}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-700 dark:text-[#ffd700]">
                    <Timer className="w-3.5 h-3.5" />
                    {formatLiveSeconds(entry.breakStart, nowMs)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Symmetric Row 3: Present Today & Daily Break Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Present Today Table (Agent, Status, Shift Time + Punch In/Out) */}
        <div
          data-testid="present-today-card"
          className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                Present Today
              </h2>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                {presentTodayEntries.length}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Agent • Status • Shift time
            </span>
          </div>

          {!data || presentTodayEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center my-auto">
              No employees have punched in for this operational date yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase tracking-wider">
                    <th className="py-2 pr-4 font-semibold">Agent</th>
                    <th className="py-2 px-4 font-semibold">Status</th>
                    <th className="py-2 pl-4 font-semibold">Shift Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {presentTodayEntries.map((row) => {
                    const badge = getPresentStatusMeta(row.liveState, row.status);
                    const shiftSeconds = computePresentShiftSeconds(row, nowMs);
                    const outLabel = row.lastPunchOut
                      ? formatISTTime(row.lastPunchOut)
                      : row.status === 'ANOMALY_STALE' || row.liveState === 'ANOMALY_STALE'
                        ? 'Stale'
                        : 'Live';
                    return (
                      <tr key={row.userId}>
                        <td className="py-2.5 pr-4 font-semibold text-foreground">{row.alias}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 pl-4">
                          <div className="font-mono font-semibold text-foreground">
                            {formatSecondsAsDuration(shiftSeconds)}
                          </div>
                          <div className="text-[11px] font-mono text-muted-foreground">
                            {formatISTTime(row.firstPunchIn)} → {outLabel}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Daily Break Summary (Symmetric 3-col table across all Present Today employees) */}
        <div
          data-testid="daily-break-summary-card"
          className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500 dark:text-[#ffd700]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                Daily Break Summary
              </h2>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-[#ffd700]">
                {data?.totalBreaksSummary.length ?? 0}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Agent • Breaks • Duration
            </span>
          </div>

          {!data || data.totalBreaksSummary.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center my-auto">
              No punched-in break data recorded yet today.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase tracking-wider">
                    <th className="py-2 pr-4 font-semibold">Agent</th>
                    <th className="py-2 px-4 font-semibold">No. of Breaks</th>
                    <th className="py-2 pl-4 font-semibold">Total Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {data.totalBreaksSummary.map((row) => {
                    const baseSeconds =
                      row.completedBreakSeconds ?? row.completedBreakMinutes * 60;
                    const activeExtraSeconds = row.activeBreakStart
                      ? Math.max(
                          0,
                          Math.floor((nowMs - new Date(row.activeBreakStart).getTime()) / 1000)
                        )
                      : 0;
                    const totalSeconds = baseSeconds + activeExtraSeconds;
                    return (
                      <tr key={row.userId}>
                        <td className="py-2.5 pr-4 font-semibold text-foreground">{row.alias}</td>
                        <td className="py-2.5 px-4 font-mono text-foreground">{row.breakCount}</td>
                        <td className="py-2.5 pl-4 font-mono text-foreground">
                          {formatSecondsAsDuration(totalSeconds)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* Pending Leave & Regularization Request Previews (Max 2 items + View All) */}
      {(canApproveLeaves || canEditReg) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Pending Leave Requests */}
          {canApproveLeaves && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-amber-500 dark:text-[#ffd700]" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                      Pending Leave Requests
                    </h2>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-[#ffd700]">
                      {data?.pendingLeaveCount ?? 0}
                    </span>
                  </div>
                  <Link
                    href="/admin/leaves"
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-[#ffd700] hover:underline"
                  >
                    <span>View All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {!data || data.pendingLeavesPreview.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No pending leave requests.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.pendingLeavesPreview.slice(0, 2).map((lv) => (
                      <li
                        key={lv.id}
                        className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-foreground">
                            {lv.user.alias || lv.user.name}
                          </p>
                          <p className="text-muted-foreground">
                            {lv.leaveType.name} • {lv.startDate} to {lv.endDate}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-amber-700 dark:text-[#ffd700]">
                          {lv.totalDays}d
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Pending Regularization Requests */}
          {canEditReg && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-amber-500 dark:text-[#ffd700]" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-foreground font-serif">
                      Pending Regularization Requests
                    </h2>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-[#ffd700]">
                      {data?.pendingRegularizationCount ?? 0}
                    </span>
                  </div>
                  <Link
                    href="/admin/regularizations"
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-[#ffd700] hover:underline"
                  >
                    <span>View All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {!data || data.pendingRegularizationsPreview.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    No pending regularization requests.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.pendingRegularizationsPreview.slice(0, 2).map((reg) => {
                      const isBreak = reg.kind === 'BREAK';
                      return (
                        <li
                          key={`${reg.kind ?? 'ATTENDANCE'}-${reg.id}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-foreground">
                                {reg.user.alias || reg.user.name}
                              </p>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  isBreak
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-[#ffd700] border-amber-500/30'
                                    : 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30'
                                }`}
                              >
                                {isBreak ? `BREAK • ${reg.action ?? 'EDIT'}` : 'ATTENDANCE'}
                              </span>
                            </div>
                            <p className="text-muted-foreground truncate mt-0.5">{reg.reason}</p>
                          </div>
                          <div className="text-right shrink-0 font-mono text-[11px] text-muted-foreground">
                            <div>{reg.workDate}</div>
                            <div>
                              {isBreak
                                ? reg.action === 'DELETE'
                                  ? 'Remove Break'
                                  : `${formatISTTime(reg.requestedBreakStart)} – ${formatISTTime(reg.requestedBreakEnd)}`
                                : `${formatISTTime(reg.requestedPunchIn)} – ${formatISTTime(reg.requestedPunchOut)}`}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
