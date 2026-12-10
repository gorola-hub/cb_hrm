import { formatInTimeZone } from 'date-fns-tz';

export const IST_TIMEZONE = 'Asia/Kolkata';
export const STALE_AFTER_SHIFT_END_MINS = 180; // 3 hours past scheduled shift end (Decision 14)
export const UNSHIFTED_STALE_FALLBACK_MS = 12 * 60 * 60 * 1000; // 12h fallback when unshifted
export const STALE_SHIFT_THRESHOLD_MS = UNSHIFTED_STALE_FALLBACK_MS;
export const OPERATIONAL_ROLLOVER_CUTOFF_HOUR_IST = 12; // 12:00 PM IST

/**
 * Returns the current or provided date formatted as YYYY-MM-DD in Indian Standard Time (IST).
 * Rule BR-IST-001: workDate is strictly anchored to this value.
 */
export function getISTDateString(date: Date = new Date()): string {
  return formatInTimeZone(date, IST_TIMEZONE, 'yyyy-MM-dd');
}

/**
 * Returns the 0..23 hour in Indian Standard Time (IST).
 */
export function getISTHour(date: Date = new Date()): number {
  return parseInt(formatInTimeZone(date, IST_TIMEZONE, 'H'), 10);
}

/**
 * Returns the previous calendar date (YYYY-MM-DD) relative to an IST YYYY-MM-DD string or Date.
 */
export function getPreviousISTDateString(dateOrStr: string | Date = new Date()): string {
  const baseDateStr = typeof dateOrStr === 'string' ? dateOrStr : getISTDateString(dateOrStr);
  const utcNoon = new Date(`${baseDateStr}T12:00:00.000Z`);
  utcNoon.setUTCDate(utcNoon.getUTCDate() - 1);
  return utcNoon.toISOString().slice(0, 10);
}

/**
 * Computes the UTC deadline after which an unclosed IN_PROGRESS shift becomes ANOMALY_STALE:
 * scheduledShiftStart + durationMins + 180 mins (or firstPunchIn + 12h if unshifted).
 */
export function computeShiftStaleDeadlineUtc(
  workDate: string,
  firstPunchIn: Date,
  shift?: { startTime: string; durationMins: number } | null
): Date {
  if (shift && shift.startTime && Number.isFinite(shift.durationMins)) {
    const scheduledStart = parseShiftStartInIST(workDate, shift.startTime);
    return new Date(
      scheduledStart.getTime() + (shift.durationMins + STALE_AFTER_SHIFT_END_MINS) * 60000
    );
  }
  return new Date(firstPunchIn.getTime() + UNSHIFTED_STALE_FALLBACK_MS);
}

/**
 * Evaluates whether an IN_PROGRESS attendance record has exceeded its stale threshold.
 */
export function isAttendanceRecordStale(
  record: {
    workDate: string;
    firstPunchIn: Date;
    shift?: { startTime: string; durationMins: number } | null;
  },
  referenceTime: Date = new Date()
): boolean {
  return (
    referenceTime.getTime() >
    computeShiftStaleDeadlineUtc(record.workDate, record.firstPunchIn, record.shift).getTime()
  );
}

/**
 * Returns the 24-hr time formatted as HH:mm in IST.
 */
export function getISTTimeString(date: Date = new Date()): string {
  return formatInTimeZone(date, IST_TIMEZONE, 'HH:mm');
}

/**
 * Converts a workDate (YYYY-MM-DD) and a 24-hr IST time string (e.g. "19:00") into a JavaScript Date object (in UTC).
 */
export function parseShiftStartInIST(workDate: string, startTimeStr: string): Date {
  return new Date(`${workDate}T${startTimeStr}:00+05:30`);
}

/**
 * Formats a UTC Date/ISO string as HH:mm in Asia/Kolkata (IST).
 */
export function formatISTTime(value?: string | Date | null): string {
  if (!value) return '--:--';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-US', {
    timeZone: IST_TIMEZONE,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Formats a UTC Date/ISO string as YYYY-MM-DDTHH:mm in Asia/Kolkata (IST) for datetime-local inputs.
 */
export function toISTDateTimeLocal(
  value?: string | Date | null,
  fallbackWorkDate?: string,
  fallbackTime = '19:00'
): string {
  if (!value) {
    return fallbackWorkDate ? `${fallbackWorkDate}T${fallbackTime}` : '';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

export function fromISTDateTimeLocal(localVal: string): string | null {
  if (!localVal) return null;
  const d = new Date(`${localVal}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatMinutesAsDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatSecondsAsDuration(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function sumBreakDurationSeconds(
  breaks: Array<{
    breakStart: string | Date;
    breakEnd: string | Date | null;
    durationMinutes?: number;
  }> = [],
  nowMs: number = Date.now()
): number {
  let totalSeconds = 0;
  for (const brk of breaks) {
    const startMs = new Date(brk.breakStart).getTime();
    if (!Number.isNaN(startMs)) {
      const endMs = brk.breakEnd ? new Date(brk.breakEnd).getTime() : nowMs;
      if (!Number.isNaN(endMs)) {
        totalSeconds += Math.max(0, Math.floor((endMs - startMs) / 1000));
        continue;
      }
    }
    totalSeconds += Math.max(0, Math.round((brk.durationMinutes ?? 0) * 60));
  }
  return totalSeconds;
}

export function computeSpanSeconds(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
  fallbackMinutes: number = 0,
  nowMs?: number
): number {
  if (start) {
    const startMs = new Date(start).getTime();
    const endMs = end ? new Date(end).getTime() : nowMs;
    if (!Number.isNaN(startMs) && endMs !== undefined && !Number.isNaN(endMs)) {
      return Math.max(0, Math.floor((endMs - startMs) / 1000));
    }
  }
  return Math.max(0, Math.round(fallbackMinutes * 60));
}

export interface NormalizedBreakInterval {
  id?: string;
  breakStart: Date;
  breakEnd: Date;
  durationMinutes: number;
}

export type BreakIntervalValidationResult =
  | { success: true; intervals: NormalizedBreakInterval[]; totalBreakMinutes: number }
  | { success: false; error: { code: string; message: string; status: number } };

/**
 * Validates closed break intervals against shift bounds and non-overlap rules (Rule BR-REG-002).
 */
export function validateBreakIntervals(params: {
  breaks: Array<{
    id?: string;
    breakStart?: string | Date | null;
    breakEnd?: string | Date | null;
  }>;
  windowStart: Date;
  windowEnd: Date;
}): BreakIntervalValidationResult {
  const normalized: NormalizedBreakInterval[] = [];

  for (const raw of params.breaks) {
    const start = raw.breakStart instanceof Date ? raw.breakStart : raw.breakStart ? new Date(raw.breakStart) : null;
    const end = raw.breakEnd instanceof Date ? raw.breakEnd : raw.breakEnd ? new Date(raw.breakEnd) : null;

    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return {
        success: false,
        error: {
          code: 'REG_INVALID_BREAK_RANGE',
          message: 'Every break interval must have valid start and end timestamps.',
          status: 400,
        },
      };
    }

    if (end.getTime() <= start.getTime()) {
      return {
        success: false,
        error: {
          code: 'REG_INVALID_BREAK_RANGE',
          message: 'Break end time must be later than break start time.',
          status: 400,
        },
      };
    }

    if (
      start.getTime() < params.windowStart.getTime() ||
      end.getTime() > params.windowEnd.getTime()
    ) {
      return {
        success: false,
        error: {
          code: 'REG_BREAK_OUT_OF_BOUNDS',
          message: 'Break intervals must fall within the active shift punch window.',
          status: 400,
        },
      };
    }

    const durationMinutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
    normalized.push({
      id: raw.id,
      breakStart: start,
      breakEnd: end,
      durationMinutes,
    });
  }

  const sorted = [...normalized].sort((a, b) => a.breakStart.getTime() - b.breakStart.getTime());
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].breakStart.getTime() < sorted[i - 1].breakEnd.getTime()) {
      return {
        success: false,
        error: {
          code: 'REG_OVERLAPPING_BREAKS',
          message: 'Break intervals cannot overlap each other.',
          status: 400,
        },
      };
    }
  }

  const totalBreakMinutes = sorted.reduce((sum, b) => sum + b.durationMinutes, 0);
  return { success: true, intervals: sorted, totalBreakMinutes };
}

export interface ShiftTimelinessEvaluation {
  allowed: boolean;
  reason?: 'TOO_EARLY';
  isLate: boolean;
  lateMinutes: number;
}

/**
 * Evaluates punch-in time against scheduled start in IST.
 * Rule BR-IST-002: Up to 120 minutes early allowed without penalty.
 * Rule BR-IST-003: Grace period (default 15 minutes). Beyond grace -> isLate = true, lateMinutes calculated from scheduled start.
 */
export function evaluateShiftTimeliness(
  punchInUtc: Date,
  scheduledStartUtc: Date,
  graceMinutes: number = 15,
  earlyLimitMinutes: number = 120
): ShiftTimelinessEvaluation {
  const diffMinutes = Math.round((punchInUtc.getTime() - scheduledStartUtc.getTime()) / 60000);

  // If earlier than earlyLimitMinutes (e.g. 130 mins early -> diffMinutes = -130 < -120)
  if (diffMinutes < -earlyLimitMinutes) {
    return {
      allowed: false,
      reason: 'TOO_EARLY',
      isLate: false,
      lateMinutes: 0,
    };
  }

  // If on-time or early or within grace window (e.g. diffMinutes <= 15)
  if (diffMinutes <= graceMinutes) {
    return {
      allowed: true,
      isLate: false,
      lateMinutes: 0,
    };
  }

  // Late beyond grace
  return {
    allowed: true,
    isLate: true,
    lateMinutes: diffMinutes,
  };
}

/**
 * Evaluates total shift minutes (working + breaks) on punch-out.
 * Rule BR-ATT-002 (Decision 20):
 * Total >= 450 mins (7.5 hrs) -> P (Present)
 * 300 <= Total < 450 mins (5.0 - 7.5 hrs) -> HD (Half Day)
 * Total < 300 mins (< 5.0 hrs) -> A (Absent)
 */
export function evaluateAttendanceStatus(totalShiftMinutes: number): 'P' | 'HD' | 'A' {
  if (totalShiftMinutes >= 450) {
    return 'P';
  }
  if (totalShiftMinutes >= 300) {
    return 'HD';
  }
  return 'A';
}

/**
 * Returns the IST Financial Year starting year (April 1 – March 31).
 * Examples: 2026-12-01 -> 2026 (FY 2026–27), 2027-03-31 -> 2026 (FY 2026–27), 2027-04-01 -> 2027 (FY 2027–28).
 */
export function getISTFinancialYear(date: Date = new Date()): number {
  const istDate = getISTDateString(date);
  const year = parseInt(istDate.slice(0, 4), 10);
  const month = parseInt(istDate.slice(5, 7), 10);
  return month >= 4 ? year : year - 1;
}

/**
 * Returns the 1-based month index within the IST Financial Year (1 = April ... 9 = December, 10 = January, 11 = February, 12 = March).
 */
export function getISTFinancialYearMonth(date: Date = new Date()): number {
  const calendarMonth = parseInt(getISTDateString(date).slice(5, 7), 10);
  return calendarMonth >= 4 ? calendarMonth - 3 : calendarMonth + 9;
}

/**
 * Maps a calendar (year, month 1..12) to its Financial Year starting year and FY month index (1..12).
 */
export function getFinancialYearForCalendarMonth(
  calendarYear: number,
  calendarMonth: number
): { fyYear: number; fyMonth: number } {
  if (calendarMonth >= 4) {
    return { fyYear: calendarYear, fyMonth: calendarMonth - 3 };
  }
  return { fyYear: calendarYear - 1, fyMonth: calendarMonth + 9 };
}

/**
 * Returns the inclusive IST YYYY-MM-DD bounds for a Financial Year starting in `fyStartYear` (April 1 to March 31).
 */
export function getFinancialYearDateRange(fyStartYear: number): {
  startDate: string;
  endDate: string;
} {
  return {
    startDate: `${fyStartYear}-04-01`,
    endDate: `${fyStartYear + 1}-03-31`,
  };
}

/**
 * Formats a Financial Year start year (e.g. 2026) as "FY 2026–27".
 */
export function formatFinancialYearLabel(fyStartYear: number): string {
  const nextTwoDigits = String((fyStartYear + 1) % 100).padStart(2, '0');
  return `FY ${fyStartYear}–${nextTwoDigits}`;
}

/**
 * Calculates monthly accrued Paid Leaves (+1 on the 1st of each eligible month in IST)
 * within a Financial Year (`targetFyYear`: April 1 of `targetFyYear` through March 31 of `targetFyYear + 1`)
 * after a 3-month post-joining waiting period (Decision 11 & Financial Year Apr-Mar rule):
 * - Joined on/before 15th (day <= 15): waiting period includes joining month -> starts joiningMonth + 3
 * - Joined after 15th (day > 15): joining month excluded -> starts joiningMonth + 4
 * - Missing joining date (null/undefined): returns 0
 *
 * @param asOfFyMonth Optional 1..12 Financial Year month cutoff (1=Apr ... 9=Dec, 10=Jan, 11=Feb, 12=Mar).
 */
export function calculateMonthlyAccruedPaidLeaves(
  dateOfJoining: Date | null | undefined,
  targetFyYear: number,
  asOfFyMonth?: number
): number {
  if (!dateOfJoining || !Number.isInteger(targetFyYear)) {
    return 0;
  }

  const joinDateStr = getISTDateString(dateOfJoining);
  const [joinYearStr, joinMonthStr, joinDayStr] = joinDateStr.split('-');
  const joinYear = parseInt(joinYearStr, 10);
  const joinMonth = parseInt(joinMonthStr, 10);
  const joinDay = parseInt(joinDayStr, 10);

  if (!Number.isInteger(joinYear) || !Number.isInteger(joinMonth) || !Number.isInteger(joinDay)) {
    return 0;
  }

  const joinMonthIndex = joinYear * 12 + (joinMonth - 1);
  const probationMonthsOffset = joinDay <= 15 ? 3 : 4;
  const eligibleStartMonthIndex = joinMonthIndex + probationMonthsOffset;

  let defaultLimitFyMonth: number;
  if (asOfFyMonth !== undefined) {
    defaultLimitFyMonth = asOfFyMonth;
  } else {
    const curFyYear = getISTFinancialYear();
    const curFyMonth = getISTFinancialYearMonth();
    if (targetFyYear < curFyYear) {
      defaultLimitFyMonth = 12;
    } else if (targetFyYear === curFyYear) {
      defaultLimitFyMonth = curFyMonth;
    } else {
      defaultLimitFyMonth = 0;
    }
  }

  const limitFyMonth = Math.max(0, Math.min(12, Math.trunc(defaultLimitFyMonth)));
  let accrued = 0;
  for (let fyM = 1; fyM <= limitFyMonth; fyM++) {
    // fyM=1 is April of targetFyYear (calendar month index 3); fyM=10..12 is Jan..Mar of targetFyYear + 1
    const calendarMonthIndex = targetFyYear * 12 + 2 + fyM;
    if (calendarMonthIndex >= eligibleStartMonthIndex) {
      accrued++;
    }
  }

  return accrued;
}

