'use client';

import React, { useMemo, useState } from 'react';
import { X, Loader2, AlertCircle, FileEdit, Plus, Trash2 } from 'lucide-react';
import { fromISTDateTimeLocal, toISTDateTimeLocal } from '@/lib/dateUtils';

export interface RosterBreakItem {
  id: string;
  breakStart: string | Date;
  breakEnd: string | Date | null;
  durationMinutes: number;
}

export interface RosterEntryItem {
  user: {
    id: string;
    name: string;
    email: string;
    empId: string | null;
    alias: string | null;
    role: { id: string; code: string; name: string };
    designation: { id: string; code: string; name: string } | null;
  };
  assignedShift: {
    id: string;
    code: string;
    displayName: string;
    startTime: string;
  } | null;
  attendance: {
    id: string;
    workDate: string;
    firstPunchIn: string | Date;
    lastPunchOut: string | Date | null;
    grossMinutes: number;
    totalBreakMinutes: number;
    netWorkMinutes: number;
    isLate: boolean;
    lateMinutes: number;
    status: 'IN_PROGRESS' | 'P' | 'HD' | 'A' | 'WO' | 'LV' | 'ANOMALY_STALE';
    isRegularized: boolean;
  } | null;
  breaks: RosterBreakItem[];
  activeBreak: RosterBreakItem | null;
  auditLogCount: number;
  liveState:
    | 'WORKING'
    | 'ON_BREAK'
    | 'ANOMALY_STALE'
    | 'ON_LEAVE'
    | 'COMPLETED'
    | 'WEEK_OFF'
    | 'OFFLINE';
}

interface AttendanceEditModalProps {
  entry: RosterEntryItem | null;
  workDate: string;
  onClose: () => void;
  onRegularized: () => void;
}

interface EditableBreakRow {
  key: string;
  id?: string;
  breakStartLocal: string;
  breakEndLocal: string;
  initialBreakStartLocal?: string;
  initialBreakEndLocal?: string;
  originalBreakStart?: string;
  originalBreakEnd?: string | null;
}

function toExactISOString(value?: string | Date | null): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function AttendanceEditModal({
  entry,
  workDate,
  onClose,
  onRegularized,
}: AttendanceEditModalProps) {
  const initialFirstPunchInLocal = toISTDateTimeLocal(
    entry?.attendance?.firstPunchIn,
    workDate,
    '19:00'
  );
  const initialLastPunchOutLocal = entry?.attendance?.lastPunchOut
    ? toISTDateTimeLocal(entry.attendance.lastPunchOut)
    : '';

  const [firstPunchInLocal, setFirstPunchInLocal] = useState(() => initialFirstPunchInLocal);
  const [lastPunchOutLocal, setLastPunchOutLocal] = useState(() => initialLastPunchOutLocal);
  const [statusOverride, setStatusOverride] = useState<string>('AUTO');
  const [breakRows, setBreakRows] = useState<EditableBreakRow[]>(() =>
    (entry?.breaks ?? []).map((b, idx) => {
      const startLocal = toISTDateTimeLocal(b.breakStart);
      const endLocal = b.breakEnd ? toISTDateTimeLocal(b.breakEnd) : '';
      return {
        key: b.id || `brk-${idx}`,
        id: b.id,
        breakStartLocal: startLocal,
        breakEndLocal: endLocal,
        initialBreakStartLocal: startLocal,
        initialBreakEndLocal: endLocal,
        originalBreakStart: toExactISOString(b.breakStart) ?? undefined,
        originalBreakEnd: toExactISOString(b.breakEnd),
      };
    })
  );
  const [breaksModified, setBreaksModified] = useState(false);
  const initialBreakMinutesInput = String(entry?.attendance?.totalBreakMinutes ?? 0);
  const [breakMinutesInput, setBreakMinutesInput] = useState<string>(() => initialBreakMinutesInput);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedBreakMinutes = useMemo(() => {
    if (breakRows.length === 0) return Number(breakMinutesInput) || 0;
    if (!breaksModified && entry?.attendance) {
      return entry.attendance.totalBreakMinutes;
    }
    let total = 0;
    for (const row of breakRows) {
      const s =
        row.originalBreakStart && row.breakStartLocal === row.initialBreakStartLocal
          ? row.originalBreakStart
          : fromISTDateTimeLocal(row.breakStartLocal);
      const e =
        row.breakEndLocal === ''
          ? null
          : row.originalBreakEnd && row.breakEndLocal === row.initialBreakEndLocal
            ? row.originalBreakEnd
            : fromISTDateTimeLocal(row.breakEndLocal);
      if (s && e) {
        const diff = Math.round((new Date(e).getTime() - new Date(s).getTime()) / 60000);
        if (diff > 0) total += diff;
      }
    }
    return total;
  }, [breakRows, breakMinutesInput, breaksModified, entry?.attendance]);

  if (!entry) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!entry || saving) return;
    setError(null);
    setSaving(true);

    try {
      const resolvedFirstPunchIn =
        entry.attendance?.firstPunchIn && firstPunchInLocal === initialFirstPunchInLocal
          ? toExactISOString(entry.attendance.firstPunchIn)
          : fromISTDateTimeLocal(firstPunchInLocal);

      const resolvedLastPunchOut =
        lastPunchOutLocal === ''
          ? null
          : entry.attendance?.lastPunchOut && lastPunchOutLocal === initialLastPunchOutLocal
            ? toExactISOString(entry.attendance.lastPunchOut)
            : fromISTDateTimeLocal(lastPunchOutLocal);

      const payload: Record<string, unknown> = {
        attendanceRecordId: entry.attendance?.id,
        userId: entry.user.id,
        workDate,
        firstPunchIn: resolvedFirstPunchIn,
        lastPunchOut: resolvedLastPunchOut,
        reason,
      };

      if (breakRows.length === 0 && (breaksModified || breakMinutesInput !== initialBreakMinutesInput)) {
        payload.totalBreakMinutesOverride = Number(breakMinutesInput) || 0;
      }

      if (breaksModified) {
        payload.breaks = breakRows.map((row) => ({
          id: row.id,
          breakStart:
            row.originalBreakStart && row.breakStartLocal === row.initialBreakStartLocal
              ? row.originalBreakStart
              : fromISTDateTimeLocal(row.breakStartLocal) || row.breakStartLocal,
          breakEnd:
            row.breakEndLocal === ''
              ? null
              : row.originalBreakEnd && row.breakEndLocal === row.initialBreakEndLocal
                ? row.originalBreakEnd
                : fromISTDateTimeLocal(row.breakEndLocal) || null,
        }));
      }

      if (statusOverride !== 'AUTO') {
        payload.status = statusOverride;
      }

      const res = await fetch('/api/admin/attendance/regularize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error?.message || 'Unable to regularize attendance record.');
        return;
      }

      onRegularized();
      onClose();
    } catch {
      setError('Network error while regularizing attendance record.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        className="bg-card border border-border rounded-2xl w-full max-w-2xl my-auto shadow-2xl p-6 card-noise text-card-foreground space-y-5"
      >
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-600/30 dark:bg-amber-400/15 dark:border-amber-400/30 flex items-center justify-center text-amber-700 dark:text-[#ffd700]">
              <FileEdit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground font-serif">
                Regularize Attendance &amp; Breaks — {entry.user.name}
              </h3>
              <p className="text-xs text-muted-foreground font-serif">
                Work Date: <span className="font-mono text-foreground">{workDate}</span> (IST)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reg-punch-in"
                className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
              >
                First Punch-In (IST)
              </label>
              <input
                id="reg-punch-in"
                type="datetime-local"
                value={firstPunchInLocal}
                onChange={(e) => setFirstPunchInLocal(e.target.value)}
                className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-xs font-mono text-foreground"
              />
            </div>

            <div>
              <label
                htmlFor="reg-punch-out"
                className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
              >
                Last Punch-Out (IST)
              </label>
              <input
                id="reg-punch-out"
                type="datetime-local"
                value={lastPunchOutLocal}
                onChange={(e) => setLastPunchOutLocal(e.target.value)}
                className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-xs font-mono text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reg-break-mins"
                className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
              >
                Total Break Minutes
              </label>
              <input
                id="reg-break-mins"
                type="number"
                min="0"
                disabled={breakRows.length > 0}
                value={breakRows.length > 0 ? String(computedBreakMinutes) : breakMinutesInput}
                onChange={(e) => setBreakMinutesInput(e.target.value)}
                className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm font-mono text-foreground disabled:opacity-70"
              />
            </div>

            <div>
              <label
                htmlFor="reg-status"
                className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
              >
                Status Evaluation
              </label>
              <select
                id="reg-status"
                value={statusOverride}
                onChange={(e) => setStatusOverride(e.target.value)}
                className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm text-foreground"
              >
                <option value="AUTO">Auto-Calculate from Net Hours</option>
                <option value="P">P — Present (Full Day)</option>
                <option value="HD">HD — Half Day</option>
                <option value="A">A — Absent</option>
                <option value="LV">LV — Approved Leave</option>
                <option value="WO">WO — Week Off</option>
              </select>
            </div>
          </div>

          {/* Granular Break Intervals Editor */}
          <div className="space-y-2 rounded-xl border border-border bg-secondary/40 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-foreground font-serif">
                Break Intervals ({breakRows.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setBreaksModified(true);
                  setBreakRows((prev) => [
                    ...prev,
                    {
                      key: `new-${Date.now()}-${prev.length}`,
                      breakStartLocal: `${workDate}T21:00`,
                      breakEndLocal: `${workDate}T21:15`,
                    },
                  ]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 text-[#ffd700] border border-amber-400/50 text-[11px] font-bold hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>+ Add Break</span>
              </button>
            </div>

            {breakRows.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No itemized breaks listed. Add break intervals above or set total break minutes manually.
              </p>
            ) : (
              <div className="space-y-2">
                {breakRows.map((row, idx) => (
                  <div key={row.key} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                    <label className="text-[10px] font-semibold text-muted-foreground flex flex-col gap-1">
                      <span>Break #{idx + 1} Start (IST)</span>
                      <input
                        type="datetime-local"
                        aria-label={`Break #${idx + 1} Start`}
                        value={row.breakStartLocal}
                        onChange={(e) => {
                          setBreaksModified(true);
                          const val = e.target.value;
                          setBreakRows((prev) =>
                            prev.map((r) => (r.key === row.key ? { ...r, breakStartLocal: val } : r))
                          );
                        }}
                        className="rounded-lg bg-card border border-border px-2 py-1 text-[11px] font-mono text-foreground"
                      />
                    </label>
                    <label className="text-[10px] font-semibold text-muted-foreground flex flex-col gap-1">
                      <span>Break #{idx + 1} End (IST)</span>
                      <input
                        type="datetime-local"
                        aria-label={`Break #${idx + 1} End`}
                        value={row.breakEndLocal}
                        onChange={(e) => {
                          setBreaksModified(true);
                          const val = e.target.value;
                          setBreakRows((prev) =>
                            prev.map((r) => (r.key === row.key ? { ...r, breakEndLocal: val } : r))
                          );
                        }}
                        className="rounded-lg bg-card border border-border px-2 py-1 text-[11px] font-mono text-foreground"
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove break #${idx + 1}`}
                      onClick={() => {
                        setBreaksModified(true);
                        setBreakRows((prev) => prev.filter((r) => r.key !== row.key));
                      }}
                      className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-reason"
              className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
            >
              Regularization Reason (Required)
            </label>
            <textarea
              id="reg-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this attendance record is being edited or regularized..."
              className="w-full rounded-xl bg-secondary border border-border px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#ffd700]/40 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-secondary border border-border text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 font-serif"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Regularization</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

