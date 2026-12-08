'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_ROSTER_ROLES, EXCLUDED_ROSTER_ROLES } from '@/lib/constants';
import {
  computeSpanSeconds,
  formatSecondsAsDuration,
  sumBreakDurationSeconds,
} from '@/lib/dateUtils';
import {
  CalendarDays,
  ChevronDown,
  FileEdit,
  History,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AttendanceEditModal, RosterEntryItem } from './AttendanceEditModal';
import { EmployeeCalendarModal } from './EmployeeCalendarModal';
import { ShiftTimelineBar } from '@/components/attendance/ShiftTimelineBar';
import { usePermissions } from '@/components/providers/PermissionProvider';

interface FiltersMeta {
  shifts: Array<{ id: string; code: string; displayName: string; startTime: string }>;
  roles: Array<{ code: string; name: string }>;
  designations: Array<{ code: string; name: string }>;
}

interface AuditLogEntry {
  id: string;
  category?: string;
  source?: string;
  changedByRole?: string | null;
  fieldChanged?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  reason: string;
  createdAt: string;
  previousValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
  actor: { id: string; name: string; email: string; alias?: string | null };
}

function getLiveBadge(entry: RosterEntryItem) {
  switch (entry.liveState) {
    case 'WORKING':
      return {
        label: 'On Shift',
        className: 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30',
      };
    case 'ON_BREAK':
      return {
        label: 'On Break',
        className:
          'bg-amber-500/15 text-amber-800 border-amber-600/30 dark:bg-amber-400/20 dark:text-[#ffd700] dark:border-amber-400/30',
      };
    case 'ANOMALY_STALE':
      return {
        label: 'Stale',
        className: 'bg-rose-500/20 text-rose-500 dark:text-rose-400 border-rose-500/40 animate-pulse',
      };
    case 'ON_LEAVE':
      return {
        label: 'On Leave (LV)',
        className: 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
      };
    case 'WEEK_OFF':
      return {
        label: 'Week Off (WO)',
        className: 'bg-muted text-muted-foreground border-border',
      };
    case 'COMPLETED': {
      const st = entry.attendance?.status;
      if (st === 'P') {
        return {
          label: 'Present (P)',
          className: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
        };
      }
      if (st === 'HD') {
        return {
          label: 'Half Day (HD)',
          className:
            'bg-amber-500/15 text-amber-800 border-amber-600/30 dark:bg-amber-400/20 dark:text-[#ffd700] dark:border-amber-400/30',
        };
      }
      return {
        label: 'Absent (A)',
        className: 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30',
      };
    }
    default:
      return {
        label: 'Absent',
        className: 'bg-muted text-muted-foreground border-border',
      };
  }
}

function computeBreakMetrics(entry: RosterEntryItem, nowMs: number) {
  return {
    breakCount: entry.breaks.length,
    totalBreakSeconds: sumBreakDurationSeconds(entry.breaks, nowMs),
  };
}

function computeWorkSeconds(
  entry: RosterEntryItem,
  totalBreakSeconds: number,
  nowMs: number
): number {
  const att = entry.attendance;
  if (!att || att.status === 'LV' || att.status === 'WO') return 0;

  if (att.status === 'IN_PROGRESS' && att.firstPunchIn) {
    const grossSeconds = computeSpanSeconds(att.firstPunchIn, null, att.grossMinutes, nowMs);
    return Math.max(0, grossSeconds - totalBreakSeconds);
  }

  if (att.firstPunchIn && att.lastPunchOut && !att.isRegularized) {
    const grossSeconds = computeSpanSeconds(att.firstPunchIn, att.lastPunchOut, att.grossMinutes);
    return Math.max(0, grossSeconds - totalBreakSeconds);
  }

  return Math.max(0, Math.round((att.netWorkMinutes ?? 0) * 60));
}

export function LiveRosterTable() {
  const [explicitDate, setExplicitDate] = useState<string | null>(null);
  const [resolvedWorkDate, setResolvedWorkDate] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([...DEFAULT_ROSTER_ROLES]);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleDropdownRef = useRef<HTMLDivElement>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [roster, setRoster] = useState<RosterEntryItem[]>([]);
  const [filtersMeta, setFiltersMeta] = useState<FiltersMeta>({
    shifts: [],
    roles: [],
    designations: [],
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { hasPermission } = usePermissions();
  const canRegularize = hasPermission('attendance:edit');
  const canViewAudit = hasPermission('attendance:audit-log');

  const [editingEntry, setEditingEntry] = useState<RosterEntryItem | null>(null);
  const [calendarEmployee, setCalendarEmployee] = useState<{
    userId: string;
    alias: string;
    name: string;
    roleCode: string;
  } | null>(null);
  const [auditModal, setAuditModal] = useState<{
    employeeName: string;
    logs: AuditLogEntry[];
    loading: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectableRoles = useMemo(
    () =>
      filtersMeta.roles.filter(
        (r) =>
          !EXCLUDED_ROSTER_ROLES.includes(
            r.code.toUpperCase() as (typeof EXCLUDED_ROSTER_ROLES)[number]
          )
      ),
    [filtersMeta.roles]
  );

  const selectedRoleSummary = useMemo(() => {
    if (selectedRoles.length === 0) return 'No role selected';
    if (selectedRoles.length <= 2) {
      return selectedRoles
        .map((code) => selectableRoles.find((r) => r.code === code)?.name ?? code)
        .join(', ');
    }
    return `${selectedRoles.length} roles selected`;
  }, [selectedRoles, selectableRoles]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(event.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const toggleRole = (code: string) => {
    const normalized = code.toUpperCase();
    if (EXCLUDED_ROSTER_ROLES.includes(normalized as (typeof EXCLUDED_ROSTER_ROLES)[number])) {
      return;
    }
    setSelectedRoles((prev) =>
      prev.includes(normalized) ? prev.filter((item) => item !== normalized) : [...prev, normalized]
    );
  };

  const fetchRoster = useCallback(
    async (silent: boolean = false) => {
      if (selectedRoles.length === 0) {
        setLoading(false);
        setError(null);
        setRoster([]);
        return;
      }

      try {
        if (!silent) {
          setLoading(true);
        }
        setError(null);
        const params = new URLSearchParams();
        if (explicitDate) params.set('date', explicitDate);
        if (shiftId) params.set('shiftId', shiftId);
        params.set('roleCodes', selectedRoles.join(','));
        if (statusFilter !== 'ALL') params.set('status', statusFilter);
        if (search.trim()) params.set('search', search.trim());

        const res = await fetch(`/api/admin/attendance?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setRoster(json.data.roster);
          if (json.data.workDate) {
            setResolvedWorkDate(json.data.workDate);
          }
          if (json.data.filtersMeta) {
            setFiltersMeta(json.data.filtersMeta);
          }
        } else {
          setError(json.error?.message || 'Failed to load company roster.');
        }
      } catch {
        if (!silent) {
          setError('Network error loading company roster.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [explicitDate, shiftId, selectedRoles, statusFilter, search]
  );

  useEffect(() => {
    fetchRoster(false);

    const silentRefresh = () => {
      if (document.visibilityState === 'visible') {
        fetchRoster(true);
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
  }, [fetchRoster]);

  async function handleOpenAuditLogs(entry: RosterEntryItem) {
    if (!entry.attendance?.id) return;
    setAuditModal({ employeeName: entry.user.alias || entry.user.name, logs: [], loading: true });
    try {
      const res = await fetch(`/api/admin/attendance/${entry.attendance.id}/audit-logs`);
      const json = await res.json();
      setAuditModal({
        employeeName: entry.user.alias || entry.user.name,
        logs: res.ok && json.success ? json.logs : [],
        loading: false,
      });
    } catch {
      setAuditModal({
        employeeName: entry.user.alias || entry.user.name,
        logs: [],
        loading: false,
      });
    }
  }

  const effectiveWorkDate = explicitDate ?? resolvedWorkDate;

  return (
    <div className="space-y-6">
      {/* Filter Bar & Timeline Roster Table */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xl card-noise space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="roster-date"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Work Date (IST)
            </label>
            <input
              id="roster-date"
              type="date"
              value={effectiveWorkDate}
              onChange={(e) => setExplicitDate(e.target.value || null)}
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-xs font-mono text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="roster-shift"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Shift
            </label>
            <select
              id="roster-shift"
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-xs text-foreground"
            >
              <option value="">All Shifts</option>
              {filtersMeta.shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName}
                </option>
              ))}
            </select>
          </div>

          <div ref={roleDropdownRef} className="relative">
            <span
              id="roster-role-label"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Department / Role
            </span>
            <button
              id="roster-role"
              type="button"
              aria-label={`Department / Role: ${selectedRoleSummary}`}
              aria-expanded={roleMenuOpen}
              onClick={() => setRoleMenuOpen((prev) => !prev)}
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-xs text-foreground flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate">{selectedRoleSummary}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
            </button>

            {roleMenuOpen && (
              <div className="absolute left-0 right-0 mt-1 z-30 rounded-xl bg-card border border-border shadow-xl p-2 space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedRoles([...DEFAULT_ROSTER_ROLES])}
                    className="text-[11px] font-semibold text-amber-700 dark:text-[#ffd700] hover:underline cursor-pointer"
                  >
                    Default (Broker)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedRoles(selectableRoles.map((r) => r.code.toUpperCase()))
                    }
                    className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Select All
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1">
                  {selectableRoles.map((r) => {
                    const code = r.code.toUpperCase();
                    const checked = selectedRoles.includes(code);
                    return (
                      <label
                        key={r.code}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-secondary/70 text-xs text-foreground cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRole(code)}
                          className="rounded border-border accent-amber-600"
                        />
                        <span>
                          {r.name} ({r.code})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="roster-search"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Search Employee
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <input
                id="roster-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Alias, name, email, or EMP ID..."
                className="w-full rounded-xl bg-secondary border border-border pl-8 pr-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'WORKING', label: 'Working' },
              { id: 'ON_BREAK', label: 'On Break' },
              { id: 'ANOMALY_STALE', label: 'Stale' },
              { id: 'LATE', label: 'Late' },
              { id: 'ON_LEAVE', label: 'On Leave' },
              { id: 'OFFLINE', label: 'Absent' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                statusFilter === pill.id
                  ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                  : 'bg-secondary text-muted-foreground border border-border hover:text-foreground'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-amber-700 dark:text-[#ffd700]" />
            <span>Loading live company roster...</span>
          </div>
        ) : selectedRoles.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground font-serif">
            <p>
              No department/role selected. Select at least one department/role to view attendance.
            </p>
            <button
              type="button"
              onClick={() => setSelectedRoles([...DEFAULT_ROSTER_ROLES])}
              className="px-4 py-1.5 rounded-full text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer"
            >
              Reset to Broker
            </button>
          </div>
        ) : roster.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground font-serif">
            No employees match the selected filters for {effectiveWorkDate || 'this operational date'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-serif">
                  <th className="py-3 pr-2 w-1 whitespace-nowrap">Alias</th>
                  <th className="py-3 px-2 w-1 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 min-w-[300px] w-full">Shift Timeline</th>
                  <th className="py-3 px-2 w-1 whitespace-nowrap">Work Time</th>
                  <th className="py-3 px-2 w-1 whitespace-nowrap text-center">Breaks</th>
                  <th className="py-3 px-2 w-1 whitespace-nowrap">Break Time</th>
                  {(canRegularize || canViewAudit) && (
                    <th className="py-3 pl-2 w-1 whitespace-nowrap text-center">Regularize</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 text-xs">
                {roster.map((entry) => {
                  const displayAlias = entry.user.alias || entry.user.name;
                  const badge = getLiveBadge(entry);
                  const { breakCount, totalBreakSeconds } = computeBreakMetrics(entry, nowMs);
                  const workSeconds = computeWorkSeconds(entry, totalBreakSeconds, nowMs);
                  const shiftInfo = entry.assignedShift
                    ? {
                        startTime: entry.assignedShift.startTime,
                        durationMins:
                          (entry.assignedShift as { durationMins?: number }).durationMins ?? 540,
                      }
                    : null;

                  return (
                    <tr
                      key={entry.user.id}
                      className="hover:bg-secondary/40 transition-colors"
                    >
                      {/* Alias (Clickable -> Monthly Calendar Modal) */}
                      <td className="py-3 pr-2 align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setCalendarEmployee({
                              userId: entry.user.id,
                              alias: displayAlias,
                              name: entry.user.name,
                              roleCode: entry.user.role.code,
                            })
                          }
                          aria-label={`View calendar for ${displayAlias}`}
                          className="group inline-flex items-center gap-1.5 font-bold text-sm text-foreground hover:text-amber-700 dark:hover:text-[#ffd700] transition cursor-pointer text-left"
                        >
                          <CalendarDays className="w-3.5 h-3.5 text-muted-foreground group-hover:text-amber-600 dark:group-hover:text-[#ffd700] shrink-0" />
                          <span>{displayAlias}</span>
                        </button>
                        <div className="text-[11px] text-muted-foreground pl-5">
                          {entry.assignedShift?.displayName ?? 'Manual / Unshifted'}
                        </div>
                      </td>

                      {/* Status + Flags */}
                      <td className="py-3 px-2 align-middle whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {entry.attendance?.isLate && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                              Late ({entry.attendance.lateMinutes}m)
                            </span>
                          )}
                          {entry.attendance?.isRegularized && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-[#ffd700] border border-amber-500/30">
                              Regularized
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Timeline Bar */}
                      <td className="py-3 px-3 align-middle w-full">
                        <ShiftTimelineBar
                          compact
                          firstPunchIn={entry.attendance?.firstPunchIn}
                          lastPunchOut={entry.attendance?.lastPunchOut}
                          status={entry.attendance?.status}
                          breaks={entry.breaks}
                          shift={shiftInfo}
                          workDate={effectiveWorkDate}
                          nowMs={nowMs}
                          placeholder={badge.label}
                        />
                      </td>

                      {/* Work Time */}
                      <td className="py-3 px-2 align-middle font-mono font-semibold text-foreground whitespace-nowrap tabular-nums">
                        {formatSecondsAsDuration(workSeconds)}
                      </td>

                      {/* Total Breaks */}
                      <td className="py-3 px-2 align-middle font-mono text-foreground whitespace-nowrap text-center">
                        {breakCount}
                      </td>

                      {/* Break Time */}
                      <td className="py-3 px-2 align-middle font-mono text-muted-foreground whitespace-nowrap tabular-nums">
                        {formatSecondsAsDuration(totalBreakSeconds)}
                      </td>

                      {/* Regularize (Icon-only for compact column) */}
                      {(canRegularize || canViewAudit) && (
                        <td className="py-3 pl-2 align-middle text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1">
                            {canRegularize && (
                              <button
                                type="button"
                                onClick={() => setEditingEntry(entry)}
                                aria-label={`Regularize attendance for ${displayAlias}`}
                                title="Regularize attendance"
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-secondary hover:bg-amber-500/15 border border-border hover:border-amber-500/40 text-amber-600 dark:text-[#ffd700] transition cursor-pointer"
                              >
                                <FileEdit className="w-4 h-4" />
                              </button>
                            )}

                            {canViewAudit && entry.auditLogCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleOpenAuditLogs(entry)}
                                aria-label={`View audit logs for ${displayAlias} (${entry.auditLogCount})`}
                                title={`Audit Logs (${entry.auditLogCount})`}
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-muted-foreground hover:text-foreground transition cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Employee Monthly Calendar Read-Only Modal */}
      <EmployeeCalendarModal
        employee={calendarEmployee}
        onClose={() => setCalendarEmployee(null)}
      />

      {/* Regularization Modal */}
      {canRegularize && editingEntry && (
        <AttendanceEditModal
          entry={editingEntry}
          workDate={effectiveWorkDate}
          onClose={() => setEditingEntry(null)}
          onRegularized={() => fetchRoster(true)}
        />
      )}

      {/* Immutable Audit Trail Modal */}
      {auditModal && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm overflow-y-auto"
        >
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-[#ffd700]" />
                <h3 className="text-base font-bold text-foreground font-serif">
                  Immutable Audit Trail — {auditModal.employeeName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAuditModal(null)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close Audit Logs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {auditModal.loading ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-amber-700 dark:text-[#ffd700]" />
              </div>
            ) : auditModal.logs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No audit entries found.</p>
            ) : (
              <div className="space-y-3">
                {auditModal.logs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-secondary border border-border rounded-xl p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-foreground">
                          {log.actor.alias || log.actor.name}
                        </span>
                        {log.changedByRole && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-card border border-border text-muted-foreground">
                            {log.changedByRole}
                          </span>
                        )}
                        {log.category && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-[#ffd700] border border-amber-500/30">
                            {log.category}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-foreground/90">
                      <strong className="text-amber-700 dark:text-[#ffd700]">Reason:</strong>{' '}
                      {log.reason}
                    </p>
                    {log.fieldChanged ? (
                      <div className="font-mono text-[11px] text-muted-foreground">
                        <strong className="text-foreground">{log.fieldChanged}:</strong>{' '}
                        <span className="text-rose-700 dark:text-rose-400">
                          {log.oldValue ?? 'None'}
                        </span>{' '}
                        →{' '}
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {log.newValue ?? 'None'}
                        </span>
                      </div>
                    ) : (
                      <div className="font-mono text-[11px] text-muted-foreground">
                        Status: {String(log.previousValues?.status ?? 'NONE')} →{' '}
                        {String(log.newValues?.status ?? '')} | Net:{' '}
                        {String(log.previousValues?.netWorkMinutes ?? 0)}m →{' '}
                        {String(log.newValues?.netWorkMinutes ?? 0)}m
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
