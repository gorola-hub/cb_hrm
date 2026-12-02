/** Default shift code applied automatically when an employee has no explicit shift assignment. */
export const DEFAULT_SHIFT_CODE = 'SHIFT_1830';

/** Baseline effective start date used when materializing default SHIFT_1830 assignments. */
export const DEFAULT_SHIFT_EFFECTIVE_FROM = new Date('2026-01-01T00:00:00.000Z');

/** Roles that cannot submit or hold personal leave requests in HRM. */
export const EXCLUDED_LEAVE_APPLICANT_ROLES = ['ADMIN', 'OWNER'] as const;

/** Roles permanently excluded from Admin Attendance roster queries and filters. */
export const EXCLUDED_ROSTER_ROLES = ['ADMIN', 'OWNER'] as const;

/** Default Department / Role selection for the Admin Attendance Command Center. */
export const DEFAULT_ROSTER_ROLES = ['BROKER'] as const;

/** Roles that automatically receive the default SHIFT_1830 assignment and fallback timeliness rules. */
export const DEFAULT_SHIFT_ELIGIBLE_ROLES = ['BROKER', 'ADMIN'] as const;

/** Roles excluded from Shift Assignment UI, history/counts, and manual shift assignments. */
export const EXCLUDED_SHIFT_ASSIGNMENT_ROLES = ['OWNER'] as const;
