'use client';

import { useState } from 'react';

export interface AttendanceDonutChartProps {
  totalActive: number;
  presentCount: number;
  onLeaveCount: number;
  absentCount: number;
  weekOffCount?: number;
}

interface SegmentDef {
  key: 'present' | 'onLeave' | 'absent';
  label: string;
  count: number;
  strokeClass: string;
  dotClass: string;
}

const RADIUS = 62;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function AttendanceDonutChart({
  totalActive,
  presentCount,
  onLeaveCount,
  absentCount,
  weekOffCount = 0,
}: AttendanceDonutChartProps) {
  const [hoveredKey, setHoveredKey] = useState<SegmentDef['key'] | null>(null);

  const segments: SegmentDef[] = [
    {
      key: 'present',
      label: 'Present',
      count: presentCount,
      strokeClass: 'stroke-emerald-500 dark:stroke-emerald-400',
      dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    },
    {
      key: 'onLeave',
      label: 'On Leave',
      count: onLeaveCount,
      strokeClass: 'stroke-amber-500 dark:stroke-[#ffd700]',
      dotClass: 'bg-amber-500 dark:bg-[#ffd700]',
    },
    {
      key: 'absent',
      label: 'Absent',
      count: absentCount,
      strokeClass: 'stroke-rose-500 dark:stroke-rose-400',
      dotClass: 'bg-rose-500 dark:bg-rose-400',
    },
  ];

  const denom = Math.max(totalActive, presentCount + onLeaveCount + absentCount, 1);
  let cumulativeFraction = 0;

  const hoveredSegment = segments.find((s) => s.key === hoveredKey) ?? null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
        <svg
          viewBox="0 0 160 160"
          className="w-44 h-44 -rotate-90"
          role="img"
          aria-label={`Attendance distribution for ${totalActive} active employees`}
        >
          {/* Base track ring (also visible when totalActive === 0) */}
          <circle
            cx="80"
            cy="80"
            r={RADIUS}
            fill="none"
            strokeWidth="18"
            className="stroke-zinc-200 dark:stroke-zinc-800"
          />

          {totalActive > 0 &&
            segments.map((seg) => {
              if (seg.count <= 0) return null;
              const fraction = seg.count / denom;
              const dashLength = fraction * CIRCUMFERENCE;
              const dashOffset = -cumulativeFraction * CIRCUMFERENCE;
              cumulativeFraction += fraction;

              const isHovered = hoveredKey === seg.key;
              return (
                <circle
                  key={seg.key}
                  cx="80"
                  cy="80"
                  r={RADIUS}
                  fill="none"
                  strokeWidth={isHovered ? 22 : 18}
                  strokeLinecap="butt"
                  strokeDasharray={`${dashLength} ${CIRCUMFERENCE - dashLength}`}
                  strokeDashoffset={dashOffset}
                  className={`${seg.strokeClass} transition-all duration-200 cursor-pointer`}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <title>{`${seg.label}: ${seg.count} (${Math.round(fraction * 100)}%)`}</title>
                </circle>
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
          {hoveredSegment ? (
            <>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {hoveredSegment.label}
              </span>
              <span className="text-2xl font-bold font-mono text-foreground">
                {hoveredSegment.count}
              </span>
              <span
                data-testid="donut-total-active"
                className="text-[10px] font-mono text-muted-foreground"
              >
                {totalActive}
              </span>
            </>
          ) : (
            <>
              <span
                data-testid="donut-total-active"
                className="text-3xl font-bold font-mono text-foreground leading-none"
              >
                {totalActive}
              </span>
              <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Total Active
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const pct =
            totalActive > 0 ? Math.round((seg.count / denom) * 100) : 0;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className="flex items-center justify-between rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs transition-colors hover:border-amber-500/40"
            >
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${seg.dotClass}`} />
                <span className="font-semibold text-foreground">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2 font-mono">
                <span className="font-bold text-foreground">{seg.count}</span>
                <span className="text-muted-foreground">({pct}%)</span>
              </div>
            </div>
          );
        })}

        {weekOffCount > 0 && (
          <div className="flex items-center justify-between px-3 pt-1 text-[11px] text-muted-foreground">
            <span>Excluded Week Offs</span>
            <span className="font-mono font-semibold">{weekOffCount}</span>
          </div>
        )}
      </div>
    </div>
  );
}
