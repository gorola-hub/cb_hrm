'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeShiftStaleDeadlineUtc,
  formatISTTime,
  formatSecondsAsDuration,
} from '@/lib/dateUtils';

export interface TimelineBreakItem {
  id: string;
  breakStart: string | Date;
  breakEnd: string | Date | null;
  durationMinutes?: number;
}

export interface TimelineSegment {
  id: string;
  type: 'work' | 'break';
  label: string;
  startMs: number;
  endMs: number;
  widthPercent: number;
  durationMinutes: number;
  durationSeconds: number;
  startIST: string;
  endIST: string;
}

interface ShiftTimelineBarProps {
  firstPunchIn?: string | Date | null;
  lastPunchOut?: string | Date | null;
  status?: string | null;
  breaks?: TimelineBreakItem[];
  shift?: { startTime: string; durationMins: number } | null;
  workDate?: string;
  nowMs?: number;
  compact?: boolean;
  placeholder?: string;
}

export function buildTimelineSegments(params: {
  firstPunchIn: string | Date;
  lastPunchOut?: string | Date | null;
  status?: string | null;
  breaks?: TimelineBreakItem[];
  shift?: { startTime: string; durationMins: number } | null;
  workDate?: string;
  nowMs?: number;
}): { segments: TimelineSegment[]; startLabel: string; endLabel: string } {
  const startDate = new Date(params.firstPunchIn);
  const startMs = startDate.getTime();
  const now = params.nowMs ?? Date.now();

  let rawEndMs: number;
  let endLabel: string;

  if (params.lastPunchOut) {
    rawEndMs = new Date(params.lastPunchOut).getTime();
    endLabel = formatISTTime(params.lastPunchOut);
  } else if (params.status === 'ANOMALY_STALE' && params.workDate) {
    rawEndMs = computeShiftStaleDeadlineUtc(params.workDate, startDate, params.shift).getTime();
    endLabel = 'Stale';
  } else if (params.status === 'ANOMALY_STALE') {
    rawEndMs = startMs + 12 * 60 * 60 * 1000;
    endLabel = 'Stale';
  } else {
    rawEndMs = Math.max(now, startMs + 60000);
    endLabel = 'Live';
  }

  const endMs = Math.max(rawEndMs, startMs + 60000);
  const totalSpanMs = endMs - startMs;

  const sortedBreaks = [...(params.breaks ?? [])]
    .map((b, idx) => {
      const bStart = Math.max(startMs, Math.min(endMs, new Date(b.breakStart).getTime()));
      const bEndRaw = b.breakEnd ? new Date(b.breakEnd).getTime() : endMs;
      const bEnd = Math.max(bStart, Math.min(endMs, bEndRaw));
      return { id: b.id, idx, bStart, bEnd, isOpen: !b.breakEnd };
    })
    .filter((b) => b.bEnd > b.bStart || b.isOpen)
    .sort((a, b) => a.bStart - b.bStart);

  const segments: TimelineSegment[] = [];
  let cursor = startMs;

  for (const brk of sortedBreaks) {
    if (brk.bStart > cursor) {
      const segSeconds = Math.max(0, Math.round((brk.bStart - cursor) / 1000));
      const segDuration = Math.max(1, Math.round(segSeconds / 60));
      segments.push({
        id: `work-${cursor}`,
        type: 'work',
        label: 'Working',
        startMs: cursor,
        endMs: brk.bStart,
        widthPercent: ((brk.bStart - cursor) / totalSpanMs) * 100,
        durationMinutes: segDuration,
        durationSeconds: segSeconds,
        startIST: formatISTTime(new Date(cursor)),
        endIST: formatISTTime(new Date(brk.bStart)),
      });
    }

    const brkSpan = Math.max(brk.bEnd - brk.bStart, totalSpanMs * 0.015);
    const brkSeconds = Math.max(0, Math.round((brk.bEnd - brk.bStart) / 1000));
    const brkDuration = Math.max(0, Math.round(brkSeconds / 60));
    segments.push({
      id: `break-${brk.id}`,
      type: 'break',
      label: `Break #${brk.idx + 1}`,
      startMs: brk.bStart,
      endMs: brk.bEnd,
      widthPercent: Math.min(100, (brkSpan / totalSpanMs) * 100),
      durationMinutes: brkDuration,
      durationSeconds: brkSeconds,
      startIST: formatISTTime(new Date(brk.bStart)),
      endIST: brk.isOpen && !params.lastPunchOut ? 'Live' : formatISTTime(new Date(brk.bEnd)),
    });

    cursor = Math.max(cursor, brk.bEnd);
  }

  if (cursor < endMs || segments.length === 0) {
    const segStart = Math.min(cursor, endMs);
    const segSeconds = Math.max(0, Math.round((endMs - segStart) / 1000));
    const segDuration = Math.max(0, Math.round(segSeconds / 60));
    segments.push({
      id: `work-tail-${segStart}`,
      type: 'work',
      label: 'Working',
      startMs: segStart,
      endMs,
      widthPercent: Math.max(2, ((endMs - segStart) / totalSpanMs) * 100),
      durationMinutes: segDuration,
      durationSeconds: segSeconds,
      startIST: formatISTTime(new Date(segStart)),
      endIST: endLabel,
    });
  }

  // Normalize widths so they sum cleanly to 100%
  const widthSum = segments.reduce((sum, s) => sum + s.widthPercent, 0);
  if (widthSum > 0) {
    for (const seg of segments) {
      seg.widthPercent = (seg.widthPercent / widthSum) * 100;
    }
  }

  return {
    segments,
    startLabel: formatISTTime(startDate),
    endLabel,
  };
}

interface HoveredSegmentState {
  segId: string;
  rect: { left: number; top: number; bottom: number; width: number };
}

export function ShiftTimelineBar({
  firstPunchIn,
  lastPunchOut,
  status,
  breaks = [],
  shift,
  workDate,
  nowMs,
  compact = false,
  placeholder,
}: ShiftTimelineBarProps) {
  const [hoverInfo, setHoverInfo] = useState<HoveredSegmentState | null>(null);

  useEffect(() => {
    if (!hoverInfo) return;
    const clearHover = () => setHoverInfo(null);
    window.addEventListener('scroll', clearHover, true);
    window.addEventListener('resize', clearHover);
    return () => {
      window.removeEventListener('scroll', clearHover, true);
      window.removeEventListener('resize', clearHover);
    };
  }, [hoverInfo]);

  const computed = useMemo(() => {
    if (!firstPunchIn || status === 'LV' || status === 'WO') return null;
    return buildTimelineSegments({
      firstPunchIn,
      lastPunchOut,
      status,
      breaks,
      shift,
      workDate,
      nowMs,
    });
  }, [firstPunchIn, lastPunchOut, status, breaks, shift, workDate, nowMs]);

  if (!computed) {
    const fallbackText =
      placeholder ??
      (status === 'LV'
        ? 'Approved Leave'
        : status === 'WO'
          ? 'Week Off'
          : 'No punch recorded');
    return (
      <div
        data-testid="shift-timeline-placeholder"
        className="w-full rounded-lg bg-muted/50 border border-border/60 px-3 py-1.5 text-[11px] font-serif text-muted-foreground text-center"
      >
        {fallbackText}
      </div>
    );
  }

  const isLive = status === 'IN_PROGRESS' && !lastPunchOut;
  const hovered = hoverInfo
    ? (computed.segments.find((s) => s.id === hoverInfo.segId) ?? null)
    : null;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const tooltipLeft = hoverInfo
    ? Math.max(120, Math.min(viewportW - 120, hoverInfo.rect.left + hoverInfo.rect.width / 2))
    : 0;
  const showBelow = hoverInfo ? hoverInfo.rect.top < 44 : false;
  const tooltipTop = hoverInfo
    ? showBelow
      ? hoverInfo.rect.bottom + 8
      : hoverInfo.rect.top - 8
    : 0;

  return (
    <div data-testid="shift-timeline-bar" className="w-full relative">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-mono text-muted-foreground shrink-0">
          {computed.startLabel}
        </span>

        <div
          onMouseLeave={() => setHoverInfo(null)}
          className={`flex-1 flex items-stretch overflow-hidden rounded-full bg-secondary border border-border ${
            compact ? 'h-3.5' : 'h-5'
          }`}
        >
          {computed.segments.map((seg) => {
            const tooltip = `${seg.label}: ${seg.startIST} → ${seg.endIST} (${formatSecondsAsDuration(seg.durationSeconds)})`;
            const colorClass =
              seg.type === 'break'
                ? 'bg-rose-500 hover:bg-rose-400'
                : isLive
                  ? 'bg-blue-500 hover:bg-blue-400'
                  : 'bg-emerald-500 hover:bg-emerald-400';

            return (
              <div
                key={seg.id}
                data-segment-type={seg.type}
                aria-label={tooltip}
                style={{ width: `${seg.widthPercent}%` }}
                onMouseEnter={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setHoverInfo({
                    segId: seg.id,
                    rect: { left: r.left, top: r.top, bottom: r.bottom, width: r.width },
                  });
                }}
                onMouseLeave={() =>
                  setHoverInfo((prev) => (prev?.segId === seg.id ? null : prev))
                }
                className={`${colorClass} transition-colors cursor-pointer border-r border-background/40 last:border-r-0`}
              />
            );
          })}
        </div>

        <span className="text-[11px] font-mono text-muted-foreground shrink-0">
          {computed.endLabel}
        </span>
      </div>

      {hovered &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: `${tooltipLeft}px`,
              top: `${tooltipTop}px`,
              transform: showBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            }}
            className="pointer-events-none fixed z-[9999] whitespace-nowrap inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-900 text-zinc-100 border border-amber-400/40 text-[11px] font-mono shadow-lg"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                hovered.type === 'break'
                  ? 'bg-rose-500'
                  : isLive
                    ? 'bg-blue-500'
                    : 'bg-emerald-500'
              }`}
            />
            <span className="font-semibold">{hovered.label}:</span>
            <span>
              {hovered.startIST} → {hovered.endIST}
            </span>
            <span className="text-[#ffd700] font-bold">
              ({formatSecondsAsDuration(hovered.durationSeconds)})
            </span>
          </div>,
          document.body
        )}
    </div>
  );
}
