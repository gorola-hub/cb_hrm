/** Default shift code applied automatically when an employee has no explicit shift assignment. */
export const DEFAULT_SHIFT_CODE = 'SHIFT_1830';

/** Baseline effective start date used when materializing default SHIFT_1830 assignments. */
export const DEFAULT_SHIFT_EFFECTIVE_FROM = new Date('2026-01-01T00:00:00.000Z');

/** Roles permitted to track attendance, submit regularizations, and appear on rosters/dashboards. */
export const ALLOWED_ATTENDANCE_ROLES = ['BROKER', 'ACCOUNTANT'] as const;

/** Roles that cannot submit or hold personal leave requests in HRM. */
export const EXCLUDED_LEAVE_APPLICANT_ROLES = ['ADMIN', 'OWNER'] as const;

/** Roles permanently excluded from Admin Attendance roster queries, filters, and personal attendance APIs. */
export const EXCLUDED_ROSTER_ROLES = ['ADMIN', 'OWNER'] as const;
export const EXCLUDED_ATTENDANCE_ROLES = ['ADMIN', 'OWNER'] as const;

/** Default Department / Role selection for the Admin Attendance Command Center & Admin Dashboard. */
export const DEFAULT_ROSTER_ROLES = ['BROKER'] as const;

/** Roles that automatically receive the default SHIFT_1830 assignment and fallback timeliness rules. */
export const DEFAULT_SHIFT_ELIGIBLE_ROLES = ['BROKER'] as const;

/** Roles excluded from Shift Assignment UI, history/counts, and manual shift assignments. */
export const EXCLUDED_SHIFT_ASSIGNMENT_ROLES = ['ADMIN', 'OWNER'] as const;
