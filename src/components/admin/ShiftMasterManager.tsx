'use client';

import React, { useState } from 'react';
import { Clock, Plus, Power, Loader2, AlertCircle, Pencil, Trash2, X } from 'lucide-react';

export interface ShiftMasterItem {
  id: string;
  code: string;
  displayName: string;
  startTime: string;
  durationMins: number;
  graceMinutes: number;
  isActive: boolean;
  _count?: {
    employeeShifts: number;
  };
}

interface ShiftMasterManagerProps {
  shifts: ShiftMasterItem[];
  onRefresh: () => void;
}

export function ShiftMasterManager({ shifts, onRefresh }: ShiftMasterManagerProps) {
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [startTime, setStartTime] = useState('19:00');
  const [durationMins, setDurationMins] = useState('540');
  const [graceMinutes, setGraceMinutes] = useState('15');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<ShiftMasterItem | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editStartTime, setEditStartTime] = useState('19:00');
  const [editDurationMins, setEditDurationMins] = useState('540');
  const [editGraceMinutes, setEditGraceMinutes] = useState('15');
  const [editSaving, setEditSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          displayName,
          startTime,
          durationMins: Number(durationMins),
          graceMinutes: Number(graceMinutes),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || 'Unable to create shift.');
        return;
      }

      setCode('');
      setDisplayName('');
      onRefresh();
    } catch {
      setError('Network error creating shift.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(shift: ShiftMasterItem) {
    setError(null);
    const res = await fetch(`/api/admin/shifts/${shift.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !shift.isActive }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error?.message || 'Failed to update shift status.');
      return;
    }
    onRefresh();
  }

  function openEditModal(shift: ShiftMasterItem) {
    setError(null);
    setEditTarget(shift);
    setEditDisplayName(shift.displayName);
    setEditStartTime(shift.startTime);
    setEditDurationMins(String(shift.durationMins));
    setEditGraceMinutes(String(shift.graceMinutes));
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget || editSaving) return;
    setEditSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/shifts/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: editDisplayName,
          startTime: editStartTime,
          durationMins: Number(editDurationMins),
          graceMinutes: Number(editGraceMinutes),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || 'Failed to update shift.');
        return;
      }
      setEditTarget(null);
      onRefresh();
    } catch {
      setError('Network error updating shift.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(shift: ShiftMasterItem) {
    setError(null);
    try {
      const res = await fetch(`/api/admin/shifts/${shift.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || 'Failed to delete shift.');
        return;
      }
      onRefresh();
    } catch {
      setError('Network error deleting shift.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Create Shift Form */}
      <form
        onSubmit={handleCreate}
        className="bg-card border border-border rounded-2xl p-6 shadow-xl card-noise space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Plus className="w-4 h-4 text-amber-700 dark:text-[#ffd700]" />
          <h2 className="text-base font-bold text-foreground font-serif">Define New IST Shift</h2>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label
              htmlFor="shift-code"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Shift Code
            </label>
            <input
              id="shift-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. SHIFT_2000"
              required
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="shift-display-name"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Display Name
            </label>
            <input
              id="shift-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="20:00 - 05:00 IST"
              required
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="shift-start-time"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Start Time (IST)
            </label>
            <input
              id="shift-start-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm font-mono text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="shift-duration"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Duration (mins)
            </label>
            <input
              id="shift-duration"
              type="number"
              min="1"
              max="1440"
              value={durationMins}
              onChange={(e) => setDurationMins(e.target.value)}
              required
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm font-mono text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="shift-grace"
              className="block text-[11px] font-semibold uppercase text-muted-foreground mb-1 font-serif"
            >
              Grace (mins)
            </label>
            <input
              id="shift-grace"
              type="number"
              min="0"
              max="180"
              value={graceMinutes}
              onChange={(e) => setGraceMinutes(e.target.value)}
              required
              className="w-full rounded-xl bg-secondary border border-border px-3 py-2 text-sm font-mono text-foreground"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 font-serif"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Create Shift</span>
          </button>
        </div>
      </form>

      {/* Catalog Grid */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xl card-noise space-y-3">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Clock className="w-4 h-4 text-amber-700 dark:text-[#ffd700]" />
          <h3 className="text-base font-bold text-foreground font-serif">Master Shift Catalog</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {shifts.map((shift) => (
            <div
              key={shift.id}
              className="bg-secondary border border-border rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-foreground font-serif">
                    {shift.displayName}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      shift.isActive
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                        : 'bg-muted text-muted-foreground border-border'
                    }`}
                  >
                    {shift.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="text-xs font-mono font-semibold text-amber-700 dark:text-[#ffd700]">{shift.code}</div>
                <div className="text-xs text-muted-foreground font-mono">
                  Start: {shift.startTime} IST • {(shift.durationMins / 60).toFixed(1)}h • Grace:{' '}
                  {shift.graceMinutes}m
                </div>
                {shift._count !== undefined && (
                  <div className="text-[11px] text-muted-foreground">
                    Active Employees:{' '}
                    <strong className="font-mono text-foreground">
                      {shift._count.employeeShifts}
                    </strong>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(shift)}
                  aria-label={`Edit shift ${shift.code}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-foreground hover:border-[#ffd700]/50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(shift)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-foreground hover:border-[#ffd700]/50 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{shift.isActive ? 'Deactivate' : 'Activate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(shift)}
                  aria-label={`Delete shift ${shift.code}`}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-card border border-border text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Shift Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden p-6 card-noise text-card-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground font-serif">
                  Edit Shift ({editTarget.code})
                </h3>
                <p className="text-xs text-muted-foreground font-serif">
                  Update schedule window, duration, or grace period
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                aria-label="Close edit shift modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-shift-display-name"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif"
                >
                  Edit Display Name
                </label>
                <input
                  id="edit-shift-display-name"
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  required
                  className="w-full h-10 rounded-xl bg-secondary border border-border px-3 text-sm text-foreground"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label
                    htmlFor="edit-shift-start-time"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif whitespace-nowrap"
                  >
                    Edit Start (IST)
                  </label>
                  <input
                    id="edit-shift-start-time"
                    type="time"
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl bg-secondary border border-border px-3 text-sm font-mono text-foreground"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-shift-duration"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif whitespace-nowrap"
                  >
                    Edit Duration (mins)
                  </label>
                  <input
                    id="edit-shift-duration"
                    type="number"
                    min="1"
                    max="1440"
                    value={editDurationMins}
                    onChange={(e) => setEditDurationMins(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl bg-secondary border border-border px-3 text-sm font-mono text-foreground"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-shift-grace"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5 font-serif whitespace-nowrap"
                  >
                    Edit Grace (mins)
                  </label>
                  <input
                    id="edit-shift-grace"
                    type="number"
                    min="0"
                    max="180"
                    value={editGraceMinutes}
                    onChange={(e) => setEditGraceMinutes(e.target.value)}
                    required
                    className="w-full h-10 rounded-xl bg-secondary border border-border px-3 text-sm font-mono text-foreground"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-secondary border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-[#ffd700] border border-amber-400/60 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 font-serif"
                >
                  {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
