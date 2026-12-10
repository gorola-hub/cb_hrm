import { AttendanceStatus, BreakRecord, Prisma, Shift } from '@prisma/client';
import {
  ALLOWED_ATTENDANCE_ROLES,
  DEFAULT_ROSTER_ROLES,
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
} from '@/lib/constants';
import {
  evaluateAttendanceStatus,
  evaluateShiftTimeliness,
  getISTDateString,
  getISTHour,
  getPreviousISTDateString,
  isAttendanceRecordStale,
  OPERATIONAL_ROLLOVER_CUTOFF_HOUR_IST,
  parseShiftStartInIST,
  sumBreakDurationSeconds,
  validateBreakIntervals,
} from '@/lib/dateUtils';
import {
  findAssignedShiftForUserDate,
  findAttendanceForRegularizationById,
  findAttendanceForRegularizationByUserDate,
  findAuditLogsByAttendanceId,
  findAuditLogsLedger,
  findLatestActiveOpenWorkDate,
  findOpenInProgressRecordsForStaleCheck,
  findRosterSnapshotForDate,
  findUserSummaryById,
  hasAttendanceRecordsForDate,
  markRecordsAsStale,
  regularizeAttendanceInTransaction,
  RegularizeAttendanceTxParams,
} from '@/repository/adminAttendance.repository';
import { findAllLeaves } from '@/repository/leave.repository';
import { isNonAdminSelfAction } from '@/service/permission.service';
import {
  countPendingRegularizations,
  findAllRegularizations,
} from '@/repository/regularization.repository';
import {
  countPendingBreakRegularizations,
  findAllBreakRegularizations,
} from '@/repository/breakRegularization.repository';
import { ensureDefaultShiftAssignments } from '@/repository/shift.repository';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type LiveRosterState =
  | 'WORKING'
  | 'ON_BREAK'
  | 'ANOMALY_STALE'
  | 'ON_LEAVE'
  | 'COMPLETED'
  | 'WEEK_OFF'
  | 'OFFLINE';

export interface LiveRosterEntry {
  user: {
    id: string;
    name: string;
    email: string;
    empId: string | null;
    alias: string | null;
    role: { id: string; code: string; name: string };
    designation: { id: string; code: string; name: string } | null;
  };
  assignedShift: Shift | null;
  attendance: {
    id: string;
    workDate: string;
    firstPunchIn: Date;
    lastPunchOut: Date | null;
    grossMinutes: number;
    totalBreakMinutes: number;
    netWorkMinutes: number;
    isLate: boolean;
    lateMinutes: number;
    status: AttendanceStatus;
    isRegularized: boolean;
    shift: Shift | null;
  } | null;
  breaks: BreakRecord[];
  activeBreak: BreakRecord | null;
  auditLogCount: number;
  liveState: LiveRosterState;
}

export interface LiveRosterKpis {
  totalEmployees: number;
  workingCount: number;
  onShiftCount: number;
  presentTodayCount: number;
  onBreakCount: number;
  lateCount: number;
  onLeaveCount: number;
  staleCount: number;
  completedCount: number;
  offlineCount: number;
}

export interface LiveRosterFilters {
  date?: string;
  shiftId?: string;
  roleCode?: string;
  roleCodes?: string[];
  designationCode?: string;
  status?: string;
  search?: string;
  referenceTime?: Date;
  userScopeIds?: string[];
}

export class DisallowedRosterRoleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DisallowedRosterRoleError';
  }
}

/**
 * Transitions any IN_PROGRESS attendance record past (shiftEnd + 3h) — or 12h fallback when unshifted — to ANOMALY_STALE (Decision 14).
 */
export async function markStaleShifts(referenceTime: Date = new Date(), userIds?: string[]) {
  const openRecords = await findOpenInProgressRecordsForStaleCheck(userIds);
  const markedIds = openRecords
    .filter((r) => isAttendanceRecordStale(r, referenceTime))
    .map((r) => r.id);

  if (markedIds.length > 0) {
    await markRecordsAsStale(markedIds);
  }

  return {
    markedCount: markedIds.length,
    markedIds,
  };
}

/**
 * Resolves the active operational IST workDate when no explicit date filter is provided (Decision 14).
 */
export async function resolveOperationalWorkDate(
  referenceTime: Date = new Date(),
  userIds?: string[]
): Promise<string> {
  const todayIST = getISTDateString(referenceTime);
  if (await hasAttendanceRecordsForDate(todayIST, userIds)) {
    return todayIST;
  }

  const latestOpenWorkDate = await findLatestActiveOpenWorkDate(todayIST, userIds);
  if (latestOpenWorkDate) {
    return latestOpenWorkDate;
  }

  if (getISTHour(referenceTime) < OPERATIONAL_ROLLOVER_CUTOFF_HOUR_IST) {
    return getPreviousISTDateString(todayIST);
  }

  return todayIST;
}

/**
 * Builds the company-wide attendance roster, KPI counts, and filter metadata for a given IST date.
 */
export async function getLiveRoster(filters: LiveRosterFilters = {}) {
  const rawRequestedRoles =
    filters.roleCodes !== undefined
      ? filters.roleCodes
      : filters.roleCode
        ? [filters.roleCode]
        : [...DEFAULT_ROSTER_ROLES];

  const selectedRoles = Array.from(
    new Set(rawRequestedRoles.map((code) => code.trim().toUpperCase()).filter(Boolean))
  );

  const disallowedRoles = selectedRoles.filter(
    (code) =>
      !ALLOWED_ATTENDANCE_ROLES.includes(code as (typeof ALLOWED_ATTENDANCE_ROLES)[number])
  );
  if (disallowedRoles.length > 0) {
    throw new DisallowedRosterRoleError(
      `Only BROKER and ACCOUNTANT roles can be filtered in attendance roster (received: ${disallowedRoles.join(', ')}).`
    );
  }

  const referenceTime = filters.referenceTime ?? new Date();

  // Enforce dynamic stale safeguard before resolving operational date & computing roster
  await markStaleShifts(referenceTime, filters.userScopeIds);

  const workDate =
    filters.date && DATE_PATTERN.test(filters.date)
      ? filters.date
      : await resolveOperationalWorkDate(referenceTime, filters.userScopeIds);

  await ensureDefaultShiftAssignments();
  const snapshot = await findRosterSnapshotForDate(workDate);

  const dayOfWeek = new Date(`${workDate}T12:00:00.000Z`).getUTCDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const roleScopedUsers = snapshot.users.filter((user) => {
    const code = user.role.code.toUpperCase();
    if (!ALLOWED_ATTENDANCE_ROLES.includes(code as (typeof ALLOWED_ATTENDANCE_ROLES)[number])) {
      return false;
    }
    return selectedRoles.includes(code);
  });

  const recordByUserId = new Map(snapshot.records.map((r) => [r.userId, r]));
  const shiftByUserId = new Map<string, Shift>();
  for (const assignment of snapshot.shiftAssignments) {
    if (!shiftByUserId.has(assignment.userId)) {
      shiftByUserId.set(assignment.userId, assignment.shift);
    }
  }
  const defaultShift = snapshot.shifts.find((s) => s.code === DEFAULT_SHIFT_CODE) ?? null;

  const kpis: LiveRosterKpis = {
    totalEmployees: roleScopedUsers.length,
    workingCount: 0,
    onShiftCount: 0,
    presentTodayCount: 0,
    onBreakCount: 0,
    lateCount: 0,
    onLeaveCount: 0,
    staleCount: 0,
    completedCount: 0,
    offlineCount: 0,
  };

  const fullRoster: LiveRosterEntry[] = roleScopedUsers.map((user) => {
    const rec = recordByUserId.get(user.id) ?? null;
    const isDefaultEligible = DEFAULT_SHIFT_ELIGIBLE_ROLES.includes(
      user.role.code.toUpperCase() as (typeof DEFAULT_SHIFT_ELIGIBLE_ROLES)[number]
    );
    const assignedShift =
      rec?.shift ?? shiftByUserId.get(user.id) ?? (isDefaultEligible ? defaultShift : null);
    const breaks = rec?.breaks ?? [];
    const activeBreak = breaks.find((b) => b.breakEnd === null) ?? null;

    let liveState: LiveRosterState = isWeekend ? 'WEEK_OFF' : 'OFFLINE';

    if (rec) {
      if (rec.status === 'ANOMALY_STALE') {
        liveState = 'ANOMALY_STALE';
        kpis.staleCount++;
      } else if (rec.status === 'IN_PROGRESS') {
        if (activeBreak) {
          liveState = 'ON_BREAK';
          kpis.onBreakCount++;
        } else {
          liveState = 'WORKING';
          kpis.workingCount++;
        }
        kpis.onShiftCount++;
      } else if (rec.status === 'LV') {
        liveState = 'ON_LEAVE';
        kpis.onLeaveCount++;
      } else if (rec.status === 'WO') {
        liveState = 'WEEK_OFF';
      } else {
        liveState = 'COMPLETED';
        kpis.completedCount++;
      }

      if (!['LV', 'WO', 'A'].includes(rec.status)) {
        kpis.presentTodayCount++;
      }

      if (rec.isLate) {
        kpis.lateCount++;
      }
    } else if (!isWeekend) {
      kpis.offlineCount++;
    }

    return {
      user,
      assignedShift,
      attendance: rec
        ? {
            id: rec.id,
            workDate: rec.workDate,
            firstPunchIn: rec.firstPunchIn,
            lastPunchOut: rec.lastPunchOut,
            grossMinutes: rec.grossMinutes,
            totalBreakMinutes: rec.totalBreakMinutes,
            netWorkMinutes: rec.netWorkMinutes,
            isLate: rec.isLate,
            lateMinutes: rec.lateMinutes,
            status: rec.status,
            isRegularized: rec.isRegularized,
            shift: rec.shift,
          }
        : null,
      breaks,
      activeBreak,
      auditLogCount: rec?._count.auditLogs ?? 0,
      liveState,
    };
  });

  const searchLower = filters.search?.trim().toLowerCase() ?? '';
  const filteredRoster = fullRoster.filter((entry) => {
    if (filters.shiftId && entry.assignedShift?.id !== filters.shiftId) {
      return false;
    }
    if (filters.designationCode && entry.user.designation?.code !== filters.designationCode) {
      return false;
    }
    if (filters.status && filters.status !== 'ALL') {
      const s = filters.status;
      if (s === 'LATE') {
        if (!entry.attendance?.isLate) return false;
      } else if (s === 'REGULARIZED') {
        if (!entry.attendance?.isRegularized) return false;
      } else if (['P', 'HD', 'A', 'LV', 'WO', 'IN_PROGRESS', 'ANOMALY_STALE'].includes(s)) {
        if (entry.attendance?.status !== s && !(s === 'WO' && entry.liveState === 'WEEK_OFF')) {
          return false;
        }
      } else if (entry.liveState !== s) {
        return false;
      }
    }
    if (searchLower) {
      const haystack = [
        entry.user.name,
        entry.user.email,
        entry.user.empId ?? '',
        entry.user.alias ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchLower)) {
        return false;
      }
    }
    return true;
  });

  return {
    workDate,
    isWeekend,
    kpis,
    roster: filteredRoster,
    filtersMeta: {
      shifts: snapshot.shifts,
      roles: snapshot.roles.filter((r) =>
        ALLOWED_ATTENDANCE_ROLES.includes(
          r.code.toUpperCase() as (typeof ALLOWED_ATTENDANCE_ROLES)[number]
        )
      ),
      designations: snapshot.designations,
    },
  };
}

export interface RegularizeAttendanceInput {
  attendanceRecordId?: string;
  userId?: string;
  workDate?: string;
  firstPunchIn?: string | Date | null;
  lastPunchOut?: string | Date | null;
  totalBreakMinutesOverride?: number;
  breaks?: Array<{
    id?: string;
    breakStart: string | Date;
    breakEnd?: string | Date | null;
  }>;
  status?: AttendanceStatus;
  reason: string;
  source?: 'DIRECT_EDIT' | 'REQUEST_APPROVAL';
}

function parseDateInput(value?: string | Date | null): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export type ExistingAttendanceForRegularization = NonNullable<
  Awaited<ReturnType<typeof findAttendanceForRegularizationById>>
>;

export async function prepareRegularizationTx(params: {
  existing: ExistingAttendanceForRegularization | null;
  userId: string;
  workDate: string;
  firstPunchIn?: string | Date | null;
  lastPunchOut?: string | Date | null;
  totalBreakMinutesOverride?: number;
  breaks?: Array<{
    id?: string;
    breakStart: string | Date;
    breakEnd?: string | Date | null;
  }>;
  status?: AttendanceStatus;
  adminId: string;
  reason: string;
  source?: 'DIRECT_EDIT' | 'REQUEST_APPROVAL';
}): Promise<
  | { success: true; txParams: RegularizeAttendanceTxParams }
  | { success: false; error: { code: string; message: string; status: number } }
> {
  const { existing, userId: targetUserId, workDate: targetWorkDate } = params;

  const assignedShift =
    existing?.shift ?? (await findAssignedShiftForUserDate(targetUserId, targetWorkDate));

  const parsedFirstIn = parseDateInput(params.firstPunchIn);
  const firstPunchIn =
    parsedFirstIn ??
    existing?.firstPunchIn ??
    new Date(`${targetWorkDate}T00:00:00+05:30`);

  const hasExplicitLastOut = params.lastPunchOut !== undefined;
  const lastPunchOut = hasExplicitLastOut
    ? parseDateInput(params.lastPunchOut)
    : existing?.lastPunchOut ?? null;

  if (
    hasExplicitLastOut &&
    params.lastPunchOut !== null &&
    params.lastPunchOut !== '' &&
    !lastPunchOut
  ) {
    return {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid punch-out timestamp.',
        status: 400,
      },
    };
  }

  if (
    params.firstPunchIn !== undefined &&
    params.firstPunchIn !== null &&
    params.firstPunchIn !== '' &&
    !parsedFirstIn
  ) {
    return {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid punch-in timestamp.',
        status: 400,
      },
    };
  }

  if (lastPunchOut && lastPunchOut.getTime() < firstPunchIn.getTime()) {
    return {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Punch-out time cannot be earlier than punch-in time.',
        status: 400,
      },
    };
  }

  if (params.totalBreakMinutesOverride !== undefined && params.totalBreakMinutesOverride < 0) {
    return {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Break minutes cannot be negative.',
        status: 400,
      },
    };
  }

  let breaksReplacement: RegularizeAttendanceTxParams['breaksReplacement'] = undefined;
  let totalBreakMinutes: number;

  if (params.breaks !== undefined) {
    const validated = validateBreakIntervals({
      breaks: params.breaks,
      windowStart: firstPunchIn,
      windowEnd: lastPunchOut ?? new Date(),
    });
    if (!validated.success) {
      return validated;
    }
    breaksReplacement = validated.intervals;
    totalBreakMinutes = validated.totalBreakMinutes;
  } else {
    const existingBreaksTotal = existing?.totalBreakMinutes ?? 0;
    let openBreakEstimatedMinutes = 0;
    if (existing && lastPunchOut) {
      for (const brk of existing.breaks) {
        if (!brk.breakEnd) {
          openBreakEstimatedMinutes += Math.max(
            0,
            Math.round((lastPunchOut.getTime() - brk.breakStart.getTime()) / 60000)
          );
        }
      }
    }

    totalBreakMinutes =
      params.totalBreakMinutesOverride !== undefined
        ? params.totalBreakMinutesOverride
        : existingBreaksTotal + openBreakEstimatedMinutes;
  }

  const grossMinutes = lastPunchOut
    ? Math.max(0, Math.round((lastPunchOut.getTime() - firstPunchIn.getTime()) / 60000))
    : 0;
  const netWorkMinutes = lastPunchOut ? Math.max(0, grossMinutes - totalBreakMinutes) : 0;

  let finalStatus: AttendanceStatus;
  if (params.status) {
    finalStatus = params.status;
  } else if (lastPunchOut) {
    finalStatus = evaluateAttendanceStatus(grossMinutes);
  } else {
    finalStatus = existing?.status ?? 'A';
  }

  let isLate = existing?.isLate ?? false;
  let lateMinutes = existing?.lateMinutes ?? 0;

  if (finalStatus === 'LV' || finalStatus === 'WO') {
    isLate = false;
    lateMinutes = 0;
  } else if (assignedShift && (parsedFirstIn !== null || !existing)) {
    const scheduledStartUtc = parseShiftStartInIST(targetWorkDate, assignedShift.startTime);
    const evalResult = evaluateShiftTimeliness(
      firstPunchIn,
      scheduledStartUtc,
      assignedShift.graceMinutes,
      720 // Allow flexible admin backdated/early regularization
    );
    isLate = evalResult.isLate;
    lateMinutes = evalResult.lateMinutes;
  }

  const previousValues: Prisma.InputJsonValue = existing
    ? {
        existed: true,
        workDate: existing.workDate,
        firstPunchIn: existing.firstPunchIn.toISOString(),
        lastPunchOut: existing.lastPunchOut ? existing.lastPunchOut.toISOString() : null,
        grossMinutes: existing.grossMinutes,
        totalBreakMinutes: existing.totalBreakMinutes,
        netWorkMinutes: existing.netWorkMinutes,
        isLate: existing.isLate,
        lateMinutes: existing.lateMinutes,
        status: existing.status,
        isRegularized: existing.isRegularized,
      }
    : {
        existed: false,
        workDate: targetWorkDate,
        status: 'OFFLINE',
      };

  return {
    success: true,
    txParams: {
      existingRecordId: existing?.id,
      userId: targetUserId,
      shiftId: assignedShift?.id ?? null,
      workDate: targetWorkDate,
      firstPunchIn,
      lastPunchOut,
      grossMinutes,
      totalBreakMinutes,
      netWorkMinutes,
      isLate,
      lateMinutes,
      status: finalStatus,
      actorId: params.adminId,
      source: params.source ?? 'DIRECT_EDIT',
      previousValues,
      reason: params.reason,
      closeOpenBreaksAt: lastPunchOut,
      breaksReplacement,
    },
  };
}

/**
 * Edits or creates a daily attendance record with mandatory explanation and immutable audit trail (BR-REG-001).
 */
export async function regularizeAttendance(adminId: string, input: RegularizeAttendanceInput) {
  const trimmedReason = (input.reason ?? '').trim();
  if (!trimmedReason) {
    return {
      success: false as const,
      error: {
        code: 'ADM_REGULARIZATION_REASON_REQUIRED',
        message: 'A mandatory explanation is required to edit or regularize an attendance record.',
        status: 400,
      },
    };
  }

  let existing = input.attendanceRecordId
    ? await findAttendanceForRegularizationById(input.attendanceRecordId)
    : null;

  if (!existing && input.userId && input.workDate) {
    if (!DATE_PATTERN.test(input.workDate)) {
      return {
        success: false as const,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid workDate format. Expected YYYY-MM-DD.',
          status: 400,
        },
      };
    }
    existing = await findAttendanceForRegularizationByUserDate(input.userId, input.workDate);
  }

  if (input.attendanceRecordId && !existing) {
    return {
      success: false as const,
      error: {
        code: 'ATT_RECORD_NOT_FOUND',
        message: 'Attendance record not found.',
        status: 404,
      },
    };
  }

  const targetUserId = existing?.userId ?? input.userId;
  const targetWorkDate = existing?.workDate ?? input.workDate;

  if (!targetUserId || !targetWorkDate) {
    return {
      success: false as const,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Either attendanceRecordId or userId + workDate is required.',
        status: 400,
      },
    };
  }

  if (await isNonAdminSelfAction(adminId, targetUserId)) {
    return {
      success: false as const,
      error: {
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'You cannot regularize your own attendance record.',
        status: 403,
      },
    };
  }

  if (!existing) {
    const userExists = await findUserSummaryById(targetUserId);
    if (!userExists) {
      return {
        success: false as const,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'Employee not found.',
          status: 404,
        },
      };
    }
  }

  const prepared = await prepareRegularizationTx({
    existing,
    userId: targetUserId,
    workDate: targetWorkDate,
    firstPunchIn: input.firstPunchIn,
    lastPunchOut: input.lastPunchOut,
    totalBreakMinutesOverride: input.totalBreakMinutesOverride,
    breaks: input.breaks,
    status: input.status,
    adminId,
    reason: trimmedReason,
    source: input.source ?? 'DIRECT_EDIT',
  });

  if (!prepared.success) {
    return prepared;
  }

  const { record, auditLog } = await regularizeAttendanceInTransaction(prepared.txParams);

  return {
    success: true as const,
    record,
    auditLog,
  };
}

export interface DashboardScopeOptions {
  includeAttendanceView?: boolean;
  includeRegularizations?: boolean;
  includeLeaves?: boolean;
}

/**
 * Builds the Admin Dashboard snapshot (KPIs, Donut chart, On-Shift aliases, Break cards, and top-2 pending previews).
 */
export async function getAdminDashboardSnapshot(
  filters: LiveRosterFilters = {},
  scope: DashboardScopeOptions = {
    includeAttendanceView: true,
    includeRegularizations: true,
    includeLeaves: true,
  }
) {
  const includeAttendanceView = scope.includeAttendanceView ?? true;
  const includeRegularizations = scope.includeRegularizations ?? true;
  const includeLeaves = scope.includeLeaves ?? true;

  const [
    rosterData,
    pendingLeavesAll,
    pendingAttRegsPreview,
    pendingBreakRegsPreview,
    pendingRegCount,
    pendingBreakRegCount,
  ] = await Promise.all([
    includeAttendanceView ? getLiveRoster(filters) : Promise.resolve(null),
    includeLeaves ? findAllLeaves('PENDING') : Promise.resolve([]),
    includeRegularizations
      ? findAllRegularizations({ status: 'PENDING', limit: 2 })
      : Promise.resolve([]),
    includeRegularizations
      ? findAllBreakRegularizations({ status: 'PENDING', limit: 2 })
      : Promise.resolve([]),
    includeRegularizations ? countPendingRegularizations() : Promise.resolve(0),
    includeRegularizations ? countPendingBreakRegularizations() : Promise.resolve(0),
  ]);

  const pendingRegsPreview = [
    ...pendingAttRegsPreview.map((item) => ({
      ...item,
      kind: 'ATTENDANCE' as const,
      action: null as 'ADD' | 'EDIT' | 'DELETE' | null,
      requestedBreakStart: null as Date | null,
      requestedBreakEnd: null as Date | null,
    })),
    ...pendingBreakRegsPreview.map((item) => ({
      id: item.id,
      kind: 'BREAK' as const,
      action: item.action,
      workDate: item.attendanceRecord.workDate,
      requestedPunchIn: null as Date | null,
      requestedPunchOut: null as Date | null,
      requestedBreakStart: item.requestedBreakStart,
      requestedBreakEnd: item.requestedBreakEnd,
      reason: item.reason,
      createdAt: item.createdAt,
      user: item.user,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 2);

  let presentCount = 0;
  let onLeaveCount = 0;
  let absentCount = 0;
  let weekOffCount = 0;

  const currentlyWorkingAliases: Array<{
    userId: string;
    alias: string;
    liveState: LiveRosterState;
    status: AttendanceStatus | null;
  }> = [];

  const presentTodayEntries: Array<{
    userId: string;
    alias: string;
    liveState: LiveRosterState;
    status: AttendanceStatus;
    firstPunchIn: Date;
    lastPunchOut: Date | null;
    grossMinutes: number;
    netWorkMinutes: number;
    completedBreakSeconds: number;
    activeBreakStart: Date | null;
  }> = [];

  const onBreakEntries: Array<{
    userId: string;
    alias: string;
    breakStart: Date;
  }> = [];

  const totalBreaksSummary: Array<{
    userId: string;
    alias: string;
    breakCount: number;
    completedBreakMinutes: number;
    completedBreakSeconds: number;
    activeBreakStart: Date | null;
  }> = [];

  for (const entry of rosterData?.roster ?? []) {
    const displayAlias = entry.user.alias?.trim() || entry.user.name;
    const isPresentPunchIn = Boolean(
      entry.attendance && !['LV', 'WO', 'A'].includes(entry.attendance.status)
    );

    if (isPresentPunchIn) {
      presentCount++;
    } else if (entry.liveState === 'ON_LEAVE') {
      onLeaveCount++;
    } else if (entry.liveState === 'WEEK_OFF') {
      weekOffCount++;
    } else {
      absentCount++;
    }

    if (entry.liveState === 'WORKING' && entry.attendance) {
      currentlyWorkingAliases.push({
        userId: entry.user.id,
        alias: displayAlias,
        liveState: entry.liveState,
        status: entry.attendance.status,
      });
    }

    if (entry.liveState === 'ON_BREAK' && entry.activeBreak) {
      onBreakEntries.push({
        userId: entry.user.id,
        alias: displayAlias,
        breakStart: entry.activeBreak.breakStart,
      });
    }

    if (isPresentPunchIn && entry.attendance) {
      const closedBreaks = entry.breaks.filter((b) => b.breakEnd !== null);
      const completedBreakMinutes = closedBreaks.reduce(
        (sum, b) => sum + b.durationMinutes,
        0
      );
      const completedBreakSeconds = sumBreakDurationSeconds(closedBreaks);

      presentTodayEntries.push({
        userId: entry.user.id,
        alias: displayAlias,
        liveState: entry.liveState,
        status: entry.attendance.status,
        firstPunchIn: entry.attendance.firstPunchIn,
        lastPunchOut: entry.attendance.lastPunchOut,
        grossMinutes: entry.attendance.grossMinutes,
        netWorkMinutes: entry.attendance.netWorkMinutes,
        completedBreakSeconds,
        activeBreakStart: entry.activeBreak?.breakStart ?? null,
      });

      if (entry.breaks.length > 0) {
        totalBreaksSummary.push({
          userId: entry.user.id,
          alias: displayAlias,
          breakCount: entry.breaks.length,
          completedBreakMinutes,
          completedBreakSeconds,
          activeBreakStart: entry.activeBreak?.breakStart ?? null,
        });
      }
    }
  }

  return {
    workDate: rosterData?.workDate ?? (filters.date || getISTDateString()),
    isWeekend: rosterData?.isWeekend ?? false,
    kpis: rosterData ? rosterData.kpis : null,
    filtersMeta: rosterData ? rosterData.filtersMeta : null,
    donut: rosterData
      ? {
          totalActive: rosterData.roster.length,
          presentCount,
          onLeaveCount,
          absentCount,
          weekOffCount,
        }
      : null,
    currentlyWorkingAliases,
    onShiftAliases: currentlyWorkingAliases,
    presentTodayEntries,
    onBreakEntries,
    totalBreaksSummary,
    pendingLeavesPreview: pendingLeavesAll.slice(0, 2),
    pendingLeaveCount: pendingLeavesAll.length,
    pendingRegularizationsPreview: pendingRegsPreview,
    pendingRegularizationCount: pendingRegCount + pendingBreakRegCount,
    pendingBreakRegularizationCount: pendingBreakRegCount,
  };
}

export async function getAuditLogsLedger(filters?: {
  employeeId?: string;
  actorId?: string;
  category?: string;
  categories?: string[];
  workDate?: string;
  limit?: number;
}) {
  return findAuditLogsLedger(filters);
}

/**
 * Retrieves immutable audit logs for a given attendance record.
 */
export async function getAttendanceAuditLogs(attendanceRecordId: string) {
  const existing = await findAttendanceForRegularizationById(attendanceRecordId);
  if (!existing) {
    return {
      success: false as const,
      error: {
        code: 'ATT_RECORD_NOT_FOUND',
        message: 'Attendance record not found.',
        status: 404,
      },
    };
  }

  const logs = await findAuditLogsByAttendanceId(attendanceRecordId);
  return {
    success: true as const,
    logs,
  };
}
