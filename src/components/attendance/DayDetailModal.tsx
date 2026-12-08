'use client';

import React, { useEffect, useState } from 'react';
import { X, Calendar, FileEdit, Loader2, AlertCircle, CheckCircle2, Coffee } from 'lucide-react';
import {
  computeSpanSeconds,
  formatISTTime,
  formatSecondsAsDuration,
  fromISTDateTimeLocal,
  sumBreakDurationSeconds,
  toISTDateTimeLocal,
} from '@/lib/dateUtils';
import { MonthDayAttendance } from '@/service/attendance.service';
import { AttendanceEditModal, RosterEntryItem } from '@/components/admin/AttendanceEditModal';
import { ShiftTimelineBar } from './ShiftTimelineBar';
import { usePermissions } from '@/components/providers/PermissionProvider';

export interface RegularizationRequestSummary {
  id: string;
  workDate: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string;
  adminNotes?: string | null;
  kind?: 'ATTENDANCE' | 'BREAK';
}

export interface AdminTargetEmployee {
  userId: string;
  alias: string;
  name?: string;
  roleCode?: string;
}

interface DayDetailModalProps {
  day: MonthDayAttendance | null;
  onClose: () => void;
  readOnly?: boolean;
  existingRequest?: RegularizationRequestSummary | null;
  existingBreakRequest?: RegularizationRequestSummary | null;
  adminTargetEmployee?: AdminTargetEmployee | null;
  onRegularizationSubmitted?: () => void;
}

function getNextDateString(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function DayDetailModal({
  day,
  onClose,
  readOnly = false,
  existingRequest = null,
  existingBreakRequest = null,
  adminTargetEmployee = null,
  onRegularizationSubmitted,
}: DayDetailModalProps) {
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [punchInLocal, setPunchInLocal] = useState(() =>
    day ? toISTDateTimeLocal(day.firstPunchIn, day.date, '19:00') : ''
  );
  const [punchOutLocal, setPunchOutLocal] = useState(() =>
    day
      ? toISTDateTimeLocal(
          day.lastPunchOut,
          getNextDateString(day.date),
          '04:00'
        )
      : ''
  );
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const [showBreakForm, setShowBreakForm] = useState(false);
  const [breakAction, setBreakAction] = useState<'ADD' | 'EDIT' | 'DELETE'>('ADD');
  const [selectedBreakId, setSelectedBreakId] = useState<string>(() => day?.breaks?.[0]?.id ?? '');
  const [breakStartLocal, setBreakStartLocal] = useState(() =>
    day ? toISTDateTimeLocal(day.breaks?.[0]?.breakStart ?? null, day.date, '22:00') : ''
  );
  const [breakEndLocal, setBreakEndLocal] = useState(() =>
    day ? toISTDateTimeLocal(day.breaks?.[0]?.breakEnd ?? null, day.date, '22:15') : ''
  );
  const [breakReason, setBreakReason] = useState('');
  const [breakSubmitting, setBreakSubmitting] = useState(false);
  const [breakError, setBreakError] = useState<string | null>(null);
  const [breakSubmittedNotice, setBreakSubmittedNotice] = useState<string | null>(null);

  const [showAdminEditModal, setShowAdminEditModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { hasPermission } = usePermissions();

  const isLiveDay = day?.status === 'IN_PROGRESS' && !day?.lastPunchOut;

  useEffect(() => {
    if (!day || !isLiveDay) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [day, isLiveDay]);

  if (!day) return null;

  const breakSeconds = day.breaks?.length
    ? sumBreakDurationSeconds(day.breaks, nowMs)
    : Math.max(0, Math.round(day.totalBreakMinutes * 60));
  const grossSeconds =
    day.firstPunchIn && (day.lastPunchOut || isLiveDay)
      ? computeSpanSeconds(
          day.firstPunchIn,
          day.lastPunchOut,
          day.grossMinutes,
          isLiveDay ? nowMs : undefined
        )
      : Math.max(0, Math.round(day.grossMinutes * 60));
  const netSeconds =
    day.firstPunchIn && (day.lastPunchOut || isLiveDay)
      ? Math.max(0, grossSeconds - breakSeconds)
      : Math.max(0, Math.round(day.netWorkMinutes * 60));

  function getStatusLabel(status: MonthDayAttendance['status']) {
    switch (status) {
      case 'P':
        return {
          label: 'Present (Full Day)',
          color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
        };
      case 'HD':
        return {
          label: 'Half Day',
          color:
            'bg-amber-500/15 text-amber-800 border-amber-600/30 dark:bg-[#ffd700]/20 dark:text-[#ffd700] dark:border-[#ffd700]/30',
        };
      case 'A':
        return {
          label: 'Absent',
          color: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
        };
      case 'LV':
        return {
          label: 'Approved Leave',
          color: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
        };
      case 'WO':
        return {
          label: 'Week Off',
          color: 'bg-muted text-muted-foreground border border-border',
        };
      case 'IN_PROGRESS':
        return {
          label: 'In Progress',
          color: 'bg-blue-500/20 text-blue-500 dark:text-blue-400 border border-blue-500/30',
        };
      case 'ANOMALY_STALE':
        return {
          label: 'Stale Shift (> shift end + 3h)',
          color: 'bg-rose-500/20 text-rose-400 border border-rose-500/40',
        };
      default:
        return {
          label: 'Unscheduled',
          color: 'bg-muted text-muted-foreground border border-border',
        };
    }
  }

  const statusBadge = getStatusLabel(day.status);
  const canAdminRegularize = hasPermission('attendance:edit');
  const isAdminMode = Boolean(adminTargetEmployee);
  const canRequestRegularization =
    !readOnly &&
    !isAdminMode &&
    (day.status === 'ANOMALY_STALE' ||
      day.status === 'A' ||
      day.status === 'HD' ||
      day.status === 'P');
  const canRequestBreakRegularization =
    !readOnly &&
    !isAdminMode &&
    Boolean(day.id) &&
    (day.status === 'IN_PROGRESS' ||
      day.status === 'ANOMALY_STALE' ||
      day.status === 'P' ||
      day.status === 'HD' ||
      day.status === 'A');

  const adminRosterEntry: RosterEntryItem | null = adminTargetEmployee
    ? {
        user: {
          id: adminTargetEmployee.userId,
          name: adminTargetEmployee.name || adminTargetEmployee.alias,
          email: '',
          empId: null,
          alias: adminTargetEmployee.alias,
          role: {
            id: '',
            code: adminTargetEmployee.roleCode || 'USER',
            name: adminTargetEmployee.roleCode || 'User',
          },
          designation: null,
        },
        assignedShift: day.shift
          ? {
              id: day.shift.id,
              code: day.shift.code,
              displayName: day.shift.displayName,
              startTime: day.shift.startTime,
            }
          : null,
        attendance:
          (day.id || day.firstPunchIn) && day.status
            ? {
                id: day.id ?? '',
                workDate: day.date,
                firstPunchIn: day.firstPunchIn ?? '',
                lastPunchOut: day.lastPunchOut,
                grossMinutes: day.grossMinutes,
                totalBreakMinutes: day.totalBreakMinutes,
                netWorkMinutes: day.netWorkMinutes,
                isLate: day.isLate,
                lateMinutes: day.lateMinutes,
                status: day.status,
                isRegularized: day.isRegularized,
              }
            : null,
        breaks: (day.breaks ?? []).map((brk) => ({
          id: brk.id,
          breakStart: brk.breakStart,
          breakEnd: brk.breakEnd,
          durationMinutes: brk.durationMinutes,
        })),
        activeBreak: null,
        auditLogCount: 0,
        liveState: day.status === 'IN_PROGRESS' ? 'WORKING' : 'COMPLETED',
      }
    : null;

  async function handleSubmitBreakRegularization(e: React.FormEvent) {
    e.preventDefault();
    if (!day?.id || breakSubmitting) return;
    setBreakSubmitting(true);
    setBreakError(null);

    try {
      const requestedBreakStart =
        breakAction === 'DELETE' ? null : fromISTDateTimeLocal(breakStartLocal);
      const requestedBreakEnd =
        breakAction === 'DELETE' ? null : fromISTDateTimeLocal(breakEndLocal);

      if (breakAction !== 'DELETE' && (!requestedBreakStart || !requestedBreakEnd)) {
        setBreakError('Please provide valid break start and break end times.');
        return;
      }
      if ((breakAction === 'EDIT' || breakAction === 'DELETE') && !selectedBreakId) {
        setBreakError('Please select a break to update or delete.');
        return;
      }

      const res = await fetch('/api/break-regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendanceRecordId: day.id,
          breakRecordId: breakAction === 'ADD' ? null : selectedBreakId,
          action: breakAction,
          requestedBreakStart,
          requestedBreakEnd,
          reason: breakReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBreakError(json.error?.message || 'Unable to submit break regularization request.');
        return;
      }

      setShowBreakForm(false);
      setBreakReason('');
      setBreakSubmittedNotice('Break regularization request submitted for admin review.');
      window.dispatchEvent(new CustomEvent('hrm:regularizations-updated'));
      onRegularizationSubmitted?.();
    } catch {
      setBreakError('Network error submitting break regularization request.');
    } finally {
      setBreakSubmitting(false);
    }
  }

  async function handleSubmitRegularization(e: React.FormEvent) {
    e.preventDefault();
    if (!day || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const requestedPunchIn = fromISTDateTimeLocal(punchInLocal);
      const requestedPunchOut = fromISTDateTimeLocal(punchOutLocal);
      if (!requestedPunchIn || !requestedPunchOut) {
        setSubmitError('Please provide valid punch-in and punch-out times.');
        return;
      }

      const res = await fetch('/api/regularizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workDate: day.date,
          requestedPunchIn,
          requestedPunchOut,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setSubmitError(json.error?.message || 'Unable to submit regularization request.');
        return;
      }

      setShowRequestForm(false);
      setReason('');
      setSubmittedNotice('Regularization request submitted for admin review.');
      window.dispatchEvent(new CustomEvent('hrm:regularizations-updated'));
      onRegularizationSubmitted?.();
    } catch {
      setSubmitError('Network error submitting regularization request.');
    } finally {
      setSubmitting(false);
    }
  }

  const hasActionPanel =
    canRequestRegularization ||
    canRequestBreakRegularization ||
    (isAdminMode && canAdminRegularize && Boolean(adminRosterEntry));

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        className="bg-card border border-border rounded-2xl w-full max-w-2xl my-auto shadow-2xl space-y-5 p-6 card-noise text-card-foreground"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-600/30 dark:bg-amber-400/15 dark:border-amber-400/30 flex items-center justify-center text-amber-700 dark:text-[#ffd700]">
              <Calendar className="w-5 h-5 text-amber-700 dark:text-[#ffd700]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground font-serif">
                Attendance Details
              </h3>
              <p className="text-xs text-muted-foreground font-serif">
                {day.dayOfWeek}, {day.date}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Vertical Content */}
        <div className="space-y-4">
        {/* Shift & Status Overview */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Shift Schedule
            </div>
            <div className="text-sm font-bold text-foreground mt-1.5 font-serif">
              {day.shift ? day.shift.displayName : 'Standard Schedule'}
            </div>
          </div>

          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Recorded Status
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-block px-2.5 py-0.5 rounded text-xs font-bold border ${statusBadge.color}`}
              >
                {statusBadge.label}
              </span>
              {day.isRegularized && (
                <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  Regularized
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Timestamps */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              First Punch-In (IST)
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-1.5">
              {formatISTTime(day.firstPunchIn)}
            </div>
            {day.isLate && (
              <div className="text-xs text-amber-700 dark:text-[#ffd700] mt-1 font-serif font-medium">
                Tardy by {day.lateMinutes} mins
              </div>
            )}
          </div>

          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Last Punch-Out (IST)
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-1.5">
              {formatISTTime(day.lastPunchOut)}
            </div>
          </div>
        </div>

        {/* Duration Metrics */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center text-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Gross Duration
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-1.5 tabular-nums">
              {formatSecondsAsDuration(grossSeconds)}
            </div>
          </div>

          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center text-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Total Breaks
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-1.5 tabular-nums">
              {formatSecondsAsDuration(breakSeconds)}
            </div>
          </div>

          <div className="bg-secondary border border-border rounded-xl p-4 min-h-[88px] flex flex-col justify-center text-center">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase font-serif">
              Net Working
            </div>
            <div className="text-base font-bold font-mono text-emerald-500 dark:text-emerald-400 mt-1.5 tabular-nums">
              {formatSecondsAsDuration(netSeconds)}
            </div>
          </div>
        </div>

        {/* Visual Shift Timeline Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-foreground uppercase tracking-wider font-serif">
            <span>Shift Work &amp; Break Timeline</span>
            <div className="flex items-center gap-3 text-[10px] font-normal normal-case text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Work
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" /> Break
              </span>
            </div>
          </div>
          <ShiftTimelineBar
            firstPunchIn={day.firstPunchIn}
            lastPunchOut={day.lastPunchOut}
            status={day.status}
            breaks={day.breaks}
            shift={day.shift}
            workDate={day.date}
            nowMs={nowMs}
          />
        </div>

        {/* Breaks Audit Trail */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-foreground uppercase tracking-wider font-serif">
            Itemized Break Audit Trail ({day.breaks?.length || 0})
          </div>

          {day.breaks && day.breaks.length > 0 ? (
            <div className="space-y-2">
              {day.breaks.map((brk, index) => {
                const brkSec = computeSpanSeconds(
                  brk.breakStart,
                  brk.breakEnd,
                  brk.durationMinutes,
                  brk.breakEnd ? undefined : nowMs
                );
                return (
                  <div
                    key={brk.id}
                    className="flex items-center justify-between text-xs bg-secondary border border-border rounded-xl px-3 py-2 font-mono"
                  >
                    <span className="text-muted-foreground font-serif">Break #{index + 1}</span>
                    <span className="text-foreground">
                      {formatISTTime(brk.breakStart)} &rarr; {formatISTTime(brk.breakEnd)}
                    </span>
                    <span className="text-amber-700 dark:text-[#ffd700] font-bold tabular-nums">
                      {formatSecondsAsDuration(brkSec)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground bg-secondary border border-border rounded-xl p-3 text-center font-serif">
              No breaks recorded for this shift.
            </div>
          )}
        </div>
          {hasActionPanel && (
            <div className="space-y-4 border-t border-border pt-4">
        {/* Employee Regularization Request Section */}
        {canRequestRegularization && (
          <div className="space-y-3">
            {existingRequest && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-secondary border border-border text-xs">
                <span className="font-serif text-muted-foreground">
                  Regularization Request:{' '}
                  <strong className="text-foreground">{existingRequest.status}</strong>
                </span>
                {existingRequest.adminNotes && (
                  <span className="text-muted-foreground truncate">
                    {existingRequest.adminNotes}
                  </span>
                )}
              </div>
            )}

            {submittedNotice && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{submittedNotice}</span>
              </div>
            )}

            {existingRequest?.status !== 'PENDING' && !submittedNotice && !showRequestForm && (
              <button
                type="button"
                onClick={() => setShowRequestForm(true)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer font-serif"
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Request Regularization</span>
              </button>
            )}

            {showRequestForm && (
              <form onSubmit={handleSubmitRegularization} className="space-y-3 bg-secondary border border-border rounded-xl p-4">
                <div className="text-xs font-bold text-foreground font-serif">
                  Submit Regularization Request ({day.date})
                </div>

                {submitError && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="emp-reg-punch-in"
                      className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                    >
                      Proposed Punch-In (IST)
                    </label>
                    <input
                      id="emp-reg-punch-in"
                      type="datetime-local"
                      value={punchInLocal}
                      onChange={(e) => setPunchInLocal(e.target.value)}
                      required
                      className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="emp-reg-punch-out"
                      className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                    >
                      Proposed Punch-Out (IST)
                    </label>
                    <input
                      id="emp-reg-punch-out"
                      type="datetime-local"
                      value={punchOutLocal}
                      onChange={(e) => setPunchOutLocal(e.target.value)}
                      required
                      className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="emp-reg-reason"
                    className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                  >
                    Reason
                  </label>
                  <textarea
                    id="emp-reg-reason"
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain what happened (e.g., forgot punch-out, internet outage)..."
                    required
                    className="w-full rounded-lg bg-card border border-border px-3 py-2 text-xs text-foreground resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRequestForm(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 font-serif"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Request</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Employee Break Regularization Request Section */}
        {canRequestBreakRegularization && (
          <div
            className={`${canRequestRegularization ? 'border-t border-border pt-4 ' : ''}space-y-3`}
          >
            {existingBreakRequest && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-secondary border border-border text-xs">
                <span className="font-serif text-muted-foreground">
                  Break Regularization Request:{' '}
                  <strong className="text-foreground">{existingBreakRequest.status}</strong>
                </span>
                {existingBreakRequest.adminNotes && (
                  <span className="text-muted-foreground truncate">
                    {existingBreakRequest.adminNotes}
                  </span>
                )}
              </div>
            )}

            {breakSubmittedNotice && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{breakSubmittedNotice}</span>
              </div>
            )}

            {existingBreakRequest?.status !== 'PENDING' &&
              !breakSubmittedNotice &&
              !showBreakForm && (
                <button
                  type="button"
                  onClick={() => setShowBreakForm(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-secondary text-foreground border border-border hover:bg-muted cursor-pointer font-serif"
                >
                  <Coffee className="w-3.5 h-3.5 text-amber-700 dark:text-[#ffd700]" />
                  <span>Request Break Regularization</span>
                </button>
              )}

            {showBreakForm && (
              <form
                onSubmit={handleSubmitBreakRegularization}
                className="space-y-3 bg-secondary border border-border rounded-xl p-4"
              >
                <div className="text-xs font-bold text-foreground font-serif">
                  Submit Break Regularization ({day.date})
                </div>

                {breakError && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{breakError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="emp-break-action"
                      className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                    >
                      Action
                    </label>
                    <select
                      id="emp-break-action"
                      value={breakAction}
                      onChange={(e) => {
                        const next = e.target.value as 'ADD' | 'EDIT' | 'DELETE';
                        setBreakAction(next);
                        if (next !== 'ADD' && day.breaks?.length) {
                          const target =
                            day.breaks.find((b) => b.id === selectedBreakId) ?? day.breaks[0];
                          setSelectedBreakId(target.id);
                          setBreakStartLocal(
                            toISTDateTimeLocal(target.breakStart, day.date, '22:00')
                          );
                          setBreakEndLocal(
                            toISTDateTimeLocal(target.breakEnd, day.date, '22:15')
                          );
                        }
                      }}
                      className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs text-foreground"
                    >
                      <option value="ADD">Add Missing Break</option>
                      {day.breaks && day.breaks.length > 0 && (
                        <>
                          <option value="EDIT">Edit Existing Break</option>
                          <option value="DELETE">Delete Erroneous Break</option>
                        </>
                      )}
                    </select>
                  </div>

                  {breakAction !== 'ADD' && day.breaks && day.breaks.length > 0 && (
                    <div>
                      <label
                        htmlFor="emp-break-target"
                        className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                      >
                        Select Break
                      </label>
                      <select
                        id="emp-break-target"
                        value={selectedBreakId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedBreakId(id);
                          const target = day.breaks?.find((b) => b.id === id);
                          if (target) {
                            setBreakStartLocal(
                              toISTDateTimeLocal(target.breakStart, day.date, '22:00')
                            );
                            setBreakEndLocal(
                              toISTDateTimeLocal(target.breakEnd, day.date, '22:15')
                            );
                          }
                        }}
                        className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                      >
                        {day.breaks.map((brk, idx) => (
                          <option key={brk.id} value={brk.id}>
                            Break #{idx + 1}: {formatISTTime(brk.breakStart)} –{' '}
                            {formatISTTime(brk.breakEnd)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {breakAction !== 'DELETE' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="emp-break-start"
                        className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                      >
                        Break Start (IST)
                      </label>
                      <input
                        id="emp-break-start"
                        type="datetime-local"
                        value={breakStartLocal}
                        onChange={(e) => setBreakStartLocal(e.target.value)}
                        required
                        className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="emp-break-end"
                        className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                      >
                        Break End (IST)
                      </label>
                      <input
                        id="emp-break-end"
                        type="datetime-local"
                        value={breakEndLocal}
                        onChange={(e) => setBreakEndLocal(e.target.value)}
                        required
                        className="w-full rounded-lg bg-card border border-border px-2.5 py-1.5 text-xs font-mono text-foreground"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="emp-break-reason"
                    className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
                  >
                    Break Reason
                  </label>
                  <textarea
                    id="emp-break-reason"
                    rows={2}
                    value={breakReason}
                    onChange={(e) => setBreakReason(e.target.value)}
                    placeholder="Explain the break adjustment (e.g., forgot to end break, missed logging break)..."
                    required
                    className="w-full rounded-lg bg-card border border-border px-3 py-2 text-xs text-foreground resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBreakForm(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={breakSubmitting}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 font-serif"
                  >
                    {breakSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Submit Break Request</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Admin Calendar Direct Regularization Action */}
        {isAdminMode && canAdminRegularize && adminRosterEntry && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowAdminEditModal(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer font-serif"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Regularize Attendance &amp; Breaks</span>
            </button>
          </div>
        )}
            </div>
          )}
        </div>
      </div>

      {showAdminEditModal && canAdminRegularize && adminRosterEntry && (
        <AttendanceEditModal
          entry={adminRosterEntry}
          workDate={day.date}
          onClose={() => setShowAdminEditModal(false)}
          onRegularized={() => {
            setShowAdminEditModal(false);
            onRegularizationSubmitted?.();
          }}
        />
      )}
    </div>
  );
}
