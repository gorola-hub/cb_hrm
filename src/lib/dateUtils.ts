import { formatInTimeZone } from 'date-fns-tz';

export const IST_TIMEZONE = 'Asia/Kolkata';
export const STALE_SHIFT_THRESHOLD_MS = 16 * 60 * 60 * 1000;

/**
 * Returns the current or provided date formatted as YYYY-MM-DD in Indian Standard Time (IST).
 * Rule BR-IST-001: workDate is strictly anchored to this value.
 */
export function getISTDateString(date: Date = new Date()): string {
  return formatInTimeZone(date, IST_TIMEZONE, 'yyyy-MM-dd');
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
 * Evaluates net working minutes on punch-out.
 * Rule BR-ATT-002:
 * Net >= 450 mins (7.5 hrs) -> P (Present)
 * 300 <= Net < 450 mins (5.0 - 7.5 hrs) -> HD (Half Day)
 * Net < 300 mins (< 5.0 hrs) -> A (Absent)
 */
export function evaluateAttendanceStatus(netWorkMinutes: number): 'P' | 'HD' | 'A' {
  if (netWorkMinutes >= 450) {
    return 'P';
  }
  if (netWorkMinutes >= 300) {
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

