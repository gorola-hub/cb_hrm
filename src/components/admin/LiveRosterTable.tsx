'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_ROSTER_ROLES, EXCLUDED_ROSTER_ROLES } from '@/lib/constants';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  FileEdit,
  History,
  Loader2,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { AttendanceEditModal, RosterEntryItem } from './AttendanceEditModal';

interface RosterKpis {
  totalEmployees: number;
  onShiftCount: number;
  onBreakCount: number;
  lateCount: number;
  onLeaveCount: number;
  staleCount: number;
  completedCount: number;
  offlineCount: number;
}

interface FiltersMeta {
  shifts: Array<{ id: string; code: string; displayName: string; startTime: string }>;
  roles: Array<{ code: string; name: string }>;
  designations: Array<{ code: string; name: string }>;
}

interface AuditLogEntry {
  id: string;
  reason: string;
  createdAt: string;
  previousValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
  admin: { id: string; name: string; email: string };
}

function getDefaultISTDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatISTTime(value?: string | Date | null): string {
  if (!value) return '--:--';
  return new Date(value).toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getLiveBadge(entry: RosterEntryItem) {
  switch (entry.liveState) {
    case 'WORKING':
      return {
        label: 'On Shift',
        className: 'bg-blue-500/20 text-blue-500 dark:text-blue-400 border-blue-500/30',
      };
    case 'ON_BREAK':
      return {
        label: 'On Break',
        className: 'bg-amber-500/15 text-amber-800 border-amber-600/30 dark:bg-amber-400/20 dark:text-[#ffd700] dark:border-amber-400/30',
      };
    case 'ANOMALY_STALE':
      return {
        label: 'Stale (>16h)',
        className: 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse',
      };
    case 'ON_LEAVE':
      return {
        label: 'On Leave (LV)',
        className: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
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
          className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
        };
      }
      if (st === 'HD') {
        return {
          label: 'Half Day (HD)',
          className: 'bg-amber-500/15 text-amber-800 border-amber-600/30 dark:bg-amber-400/20 dark:text-[#ffd700] dark:border-amber-400/30',
        };
      }
      return {
        label: 'Absent (A)',
        className: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
      };
    }
    default:
      return {
        label: 'Offline',
        className: 'bg-muted text-muted-foreground border-border',
      };
  }
}

export function LiveRosterTable() {
  const [workDate, setWorkDate] = useState(getDefaultISTDate);
  const [shiftId, setShiftId] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([...DEFAULT_ROSTER_ROLES]);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleDropdownRef = useRef<HTMLDivElement>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<RosterKpis | null>(null);
  const [roster, setRoster] = useState<RosterEntryItem[]>([]);
  const [filtersMeta, setFiltersMeta] = useState<FiltersMeta>({
    shifts: [],
    roles: [],
    designations: [],
  });

  const [expandedBreaks, setExpandedBreaks] = useState<Record<string, boolean>>({});
  const [editingEntry, setEditingEntry] = useState<RosterEntryItem | null>(null);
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

  const toggleRole = (code: string) => {
    const normalized = code.toUpperCase();
    if (EXCLUDED_ROSTER_ROLES.includes(normalized as (typeof EXCLUDED_ROSTER_ROLES)[number])) {
      return;
    }
    setSelectedRoles((prev) =>
      prev.includes(normalized) ? prev.filter((item) => item !== normalized) : [...prev, normalized]
    );
  };

  const fetchRoster = useCallback(async () => {
    if (selectedRoles.length === 0) {
      setLoading(false);
      setError(null);
      setRoster([]);
      setKpis((prev) =>
        prev
          ? {
              totalEmployees: 0,
              onShiftCount: 0,
              onBreakCount: 0,
              lateCount: 0,
              onLeaveCount: 0,
              staleCount: 0,
              completedCount: 0,
              offlineCount: 0,
            }
          : prev
      );
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ date: workDate });
      if (shiftId) params.set('shiftId', shiftId);
      params.set('roleCodes', selectedRoles.join(','));
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`/api/admin/attendance?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setKpis(json.data.kpis);
        setRoster(json.data.roster);
        if (json.data.filtersMeta) {
          setFiltersMeta(json.data.filtersMeta);
        }
      } else {
        setError(json.error?.message || 'Failed to load company roster.');
      }
    } catch {
      setError('Network error loading company roster.');
    } finally {
      setLoading(false);
    }
  }, [workDate, shiftId, selectedRoles, statusFilter, search]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  async function handleOpenAuditLogs(entry: RosterEntryItem) {
    if (!entry.attendance?.id) return;
    setAuditModal({ employeeName: entry.user.name, logs: [], loading: true });
    try {
      const res = await fetch(`/api/admin/attendance/${entry.attendance.id}/audit-logs`);
      const json = await res.json();
      setAuditModal({
        employeeName: entry.user.name,
        logs: res.ok && json.success ? json.logs : [],
        loading: false,
      });
    } catch {
      setAuditModal({ employeeName: entry.user.name, logs: [], loading: false });
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Metric Cards */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'On Shift Now', value: kpis.onShiftCount, icon: Activity, tone: 'text-blue-400' },
            { label: 'On Break', value: kpis.onBreakCount, icon: Coffee, tone: 'text-amber-700 dark:text-[#ffd700]' },
            { label: 'Late Today', value: kpis.lateCount, icon: Clock, tone: 'text-amber-700 dark:text-amber-400' },
            { label: 'On Leave', value: kpis.onLeaveCount, icon: UserCheck, tone: 'text-indigo-400' },
            {
              label: 'Stale Anomalies',
              value: kpis.staleCount,
              icon: AlertTriangle,
              tone: 'text-rose-400',
            },
            { label: 'Offline', value: kpis.offlineCount, icon: UserMinus, tone: 'text-muted-foreground' },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-card border border-border rounded-2xl p-4 shadow-lg card-noise space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-serif">
                    {card.label}
                  </span>
                  <Icon className={`w-4 h-4 ${card.tone}`} />
                </div>
                <div className="text-2xl font-bold font-mono text-foreground">{card.value}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Bar & Roster Container */}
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
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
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
                placeholder="Name, email, or EMP ID..."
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
              { id: 'OFFLINE', label: 'Offline' },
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
            No employees match the selected filters for {workDate}.
          </div>
        ) : (
          <div className="space-y-3">
            {roster.map((entry) => {
              const badge = getLiveBadge(entry);
              const isExpanded = Boolean(expandedBreaks[entry.user.id]);
              return (
                <div
                  key={entry.user.id}
                  className={`bg-secondary border rounded-xl p-4 space-y-3 ${
                    entry.liveState === 'ANOMALY_STALE'
                      ? 'border-rose-500/50'
                      : 'border-border'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground font-serif">
                          {entry.user.name}
                        </span>
                        {entry.user.empId && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-card border border-border text-muted-foreground">
                            {entry.user.empId}
                          </span>
                        )}
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-[#ffd700] border border-amber-400/60">
                          {entry.user.role.code}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {entry.attendance?.isLate && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 border border-amber-600/30 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30">
                            Late +{entry.attendance.lateMinutes}m
                          </span>
                        )}
                        {entry.attendance?.isRegularized && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                            Regularized
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground font-mono">
                        <span>
                          Shift: {entry.assignedShift ? entry.assignedShift.displayName : 'Unassigned'}
                        </span>
                        <span>In: {formatISTTime(entry.attendance?.firstPunchIn)}</span>
                        <span>Out: {formatISTTime(entry.attendance?.lastPunchOut)}</span>
                        <span>Break: {entry.attendance?.totalBreakMinutes ?? 0}m</span>
                        <span>Net: {entry.attendance?.netWorkMinutes ?? 0}m</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {entry.breaks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBreaks((prev) => ({
                              ...prev,
                              [entry.user.id]: !prev[entry.user.id],
                            }))
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-foreground hover:border-[#ffd700]/40 cursor-pointer"
                        >
                          <Coffee className="w-3.5 h-3.5 text-amber-700 dark:text-[#ffd700]" />
                          <span>View Breaks ({entry.breaks.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      {entry.auditLogCount > 0 && entry.attendance?.id && (
                        <button
                          type="button"
                          onClick={() => handleOpenAuditLogs(entry)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-indigo-400 hover:border-indigo-400/50 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Audit ({entry.auditLogCount})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setEditingEntry(entry)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer font-serif"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        <span>Regularize</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Break Drawer */}
                  {isExpanded && entry.breaks.length > 0 && (
                    <div className="border-t border-border pt-3 space-y-1.5">
                      {entry.breaks.map((brk, idx) => (
                        <div
                          key={brk.id}
                          className="flex items-center justify-between text-xs font-mono bg-card border border-border rounded-lg px-3 py-2"
                        >
                          <span className="font-semibold text-foreground">Break #{idx + 1}</span>
                          <span className="text-muted-foreground">
                            {formatISTTime(brk.breakStart)} →{' '}
                            {brk.breakEnd ? formatISTTime(brk.breakEnd) : 'Active'}
                          </span>
                          <span className="text-amber-700 dark:text-[#ffd700] font-semibold">
                            {brk.breakEnd ? `${brk.durationMinutes}m` : 'In Progress'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Regularization Modal */}
      {editingEntry && (
        <AttendanceEditModal
          entry={editingEntry}
          workDate={workDate}
          onClose={() => setEditingEntry(null)}
          onRegularized={fetchRoster}
        />
      )}

      {/* Immutable Audit Trail Modal */}
      {auditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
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
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {auditModal.logs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-secondary border border-border rounded-xl p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">{log.admin.name}</span>
                      <span className="font-mono text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-foreground/90">
                      <strong className="text-amber-700 dark:text-[#ffd700]">Reason:</strong> {log.reason}
                    </p>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      Status: {String(log.previousValues?.status ?? 'NONE')} →{' '}
                      {String(log.newValues?.status ?? '')} | Net:{' '}
                      {String(log.previousValues?.netWorkMinutes ?? 0)}m →{' '}
                      {String(log.newValues?.netWorkMinutes ?? 0)}m
                    </div>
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

