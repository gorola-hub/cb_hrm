'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { formatISTTime, fromISTDateTimeLocal, toISTDateTimeLocal } from '@/lib/dateUtils';
import { extractApiErrorMessage } from '@/lib/apiError';

type RegularizationStatusFilter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

interface RegularizationRequestItem {
  id: string;
  workDate: string;
  requestedPunchIn: string | null;
  requestedPunchOut: string | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  adminNotes?: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    empId: string | null;
    alias: string | null;
    role: { code: string; name: string } | null;
  };
  attendanceRecord?: {
    id: string;
    status: string;
    firstPunchIn: string | null;
    lastPunchOut: string | null;
  } | null;
  reviewedBy?: {
    id: string;
    name: string;
    alias: string | null;
  } | null;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-[#ffd700] border-amber-500/30',
  APPROVED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
  CANCELLED: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30',
};

export function AdminRegularizationTable({
  columns = 2,
}: {
  columns?: 1 | 2;
} = {}) {
  const [statusFilter, setStatusFilter] = useState<RegularizationStatusFilter>('PENDING');
  const [requests, setRequests] = useState<RegularizationRequestItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Per-row optional admin punch overrides (pre-filled with employee's requested times)
  const [editedTimes, setEditedTimes] = useState<
    Record<string, { punchIn: string; punchOut: string }>
  >({});

  // Reject modal state (reason required)
  const [rejectTarget, setRejectTarget] = useState<RegularizationRequestItem | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/admin/regularizations?status=${statusFilter}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const list: RegularizationRequestItem[] = json.data.requests ?? [];
        setRequests(list);
        setPendingCount(json.data.pendingCount ?? 0);

        const initialEdits: Record<string, { punchIn: string; punchOut: string }> = {};
        for (const item of list) {
          initialEdits[item.id] = {
            punchIn: item.requestedPunchIn ? toISTDateTimeLocal(item.requestedPunchIn) : '',
            punchOut: item.requestedPunchOut ? toISTDateTimeLocal(item.requestedPunchOut) : '',
          };
        }
        setEditedTimes(initialEdits);
      } else {
        setError(extractApiErrorMessage(json.error, 'Failed to load regularization requests'));
      }
    } catch {
      setError('Network error while loading regularization requests');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const notifyNavbar = () => {
    window.dispatchEvent(new Event('hrm:regularizations-updated'));
  };

  const handleApprove = async (item: RegularizationRequestItem) => {
    try {
      setActingId(item.id);
      setError(null);
      const edit = editedTimes[item.id];
      const payload: {
        requestedPunchIn?: string;
        requestedPunchOut?: string;
      } = {};
      const parsedIn = edit?.punchIn ? fromISTDateTimeLocal(edit.punchIn) : null;
      if (parsedIn) {
        payload.requestedPunchIn = parsedIn;
      }
      const parsedOut = edit?.punchOut ? fromISTDateTimeLocal(edit.punchOut) : null;
      if (parsedOut) {
        payload.requestedPunchOut = parsedOut;
      }

      const res = await fetch(`/api/admin/regularizations/${item.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(extractApiErrorMessage(json.error, 'Failed to approve regularization request'));
        return;
      }
      notifyNavbar();
      await fetchRequests();
    } catch {
      setError('Network error while approving request');
    } finally {
      setActingId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectNotes.trim().length < 3) {
      setRejectError('Please provide a rejection reason (at least 3 characters).');
      return;
    }

    try {
      setActingId(rejectTarget.id);
      setRejectError(null);
      const res = await fetch(`/api/admin/regularizations/${rejectTarget.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNotes: rejectNotes.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setRejectError(extractApiErrorMessage(json.error, 'Failed to reject request'));
        return;
      }
      setRejectTarget(null);
      setRejectNotes('');
      notifyNavbar();
      await fetchRequests();
    } catch {
      setRejectError('Network error while rejecting request');
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Regularization status filter"
          className="flex items-center gap-1.5 bg-secondary p-1 rounded-full border border-border"
        >
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer font-serif ${
                statusFilter === tab
                  ? 'bg-zinc-900 text-[#ffd700] border border-amber-400/60'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab}
              {tab === 'PENDING' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={fetchRequests}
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

      {loading && requests.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading regularization requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-2">
          <FileCheck2 className="w-8 h-8 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">
            No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} regularization requests
          </p>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${columns === 2 ? 'lg:grid-cols-2' : ''} gap-4`}
        >
          {requests.map((item) => {
            const displayAlias = item.user.alias || item.user.name;
            const edit = editedTimes[item.id] ?? { punchIn: '', punchOut: '' };
            const isBusy = actingId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{displayAlias}</span>
                    {item.user.alias && item.user.name !== item.user.alias && (
                      <span className="text-xs text-muted-foreground">({item.user.name})</span>
                    )}
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-secondary text-foreground">
                      {item.workDate}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        STATUS_BADGE[item.status] ?? STATUS_BADGE.PENDING
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.attendanceRecord && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        Current: {item.attendanceRecord.status} (
                        {formatISTTime(item.attendanceRecord.firstPunchIn)} –{' '}
                        {formatISTTime(item.attendanceRecord.lastPunchOut)})
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-foreground bg-secondary/40 rounded-xl px-3 py-2 border border-border/60">
                    {item.reason}
                  </p>

                  {item.status === 'PENDING' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="text-[11px] font-semibold text-muted-foreground flex flex-col gap-1">
                        <span>Corrected Punch In (IST)</span>
                        <input
                          type="datetime-local"
                          value={edit.punchIn}
                          onChange={(e) =>
                            setEditedTimes((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, punchIn: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono text-foreground"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-muted-foreground flex flex-col gap-1">
                        <span>Corrected Punch Out (IST)</span>
                        <input
                          type="datetime-local"
                          value={edit.punchOut}
                          onChange={(e) =>
                            setEditedTimes((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, punchOut: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono text-foreground"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Requested: {formatISTTime(item.requestedPunchIn)} –{' '}
                        {formatISTTime(item.requestedPunchOut)}
                      </span>
                      {item.adminNotes && <span>Notes: {item.adminNotes}</span>}
                    </div>
                  )}
                </div>

                {item.status === 'PENDING' && (
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApprove(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectNotes('');
                        setRejectError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reject regularization request"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-foreground font-serif">
                Reject Regularization Request
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Provide a clear reason for {rejectTarget.user.alias || rejectTarget.user.name} (
                {rejectTarget.workDate}).
              </p>
            </div>

            {rejectError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                {rejectError}
              </div>
            )}

            <textarea
              required
              rows={3}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="Enter rejection reason..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-1.5 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actingId === rejectTarget.id}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
