import { prisma } from '@/lib/prisma';
import {
  ALLOWED_ATTENDANCE_ROLES,
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
  EXCLUDED_SHIFT_ASSIGNMENT_ROLES,
} from '@/lib/constants';
import { formatISTTime, toISTDateTimeLocal } from '@/lib/dateUtils';
import { AttendanceStatus, BreakRecord, Prisma } from '@prisma/client';

const attendanceWithRelations = {
  shift: true,
  breaks: {
    orderBy: { breakStart: 'asc' as const },
  },
  _count: {
    select: { auditLogs: true },
  },
};

export async function findOpenInProgressRecordsForStaleCheck(userIds?: string[]) {
  return prisma.attendanceRecord.findMany({
    where: {
      status: 'IN_PROGRESS',
      lastPunchOut: null,
      ...(userIds && userIds.length > 0 ? { userId: { in: userIds } } : {}),
    },
    select: {
      id: true,
      workDate: true,
      firstPunchIn: true,
      shift: {
        select: {
          startTime: true,
          durationMins: true,
        },
      },
    },
  });
}

export async function hasAttendanceRecordsForDate(
  workDate: string,
  userIds?: string[]
): Promise<boolean> {
  const count = await prisma.attendanceRecord.count({
    where: {
      workDate,
      ...(userIds && userIds.length > 0 ? { userId: { in: userIds } } : {}),
      user: {
        role: {
          code: { in: [...ALLOWED_ATTENDANCE_ROLES] },
        },
      },
    },
  });
  return count > 0;
}

export async function findLatestActiveOpenWorkDate(
  beforeWorkDate: string,
  userIds?: string[]
): Promise<string | null> {
  const rec = await prisma.attendanceRecord.findFirst({
    where: {
      status: 'IN_PROGRESS',
      lastPunchOut: null,
      workDate: { lt: beforeWorkDate },
      ...(userIds && userIds.length > 0 ? { userId: { in: userIds } } : {}),
      user: {
        role: {
          code: { in: [...ALLOWED_ATTENDANCE_ROLES] },
        },
      },
    },
    orderBy: { workDate: 'desc' },
    select: { workDate: true },
  });
  return rec?.workDate ?? null;
}

export async function markRecordsAsStale(ids: string[]) {
  if (ids.length === 0) return { count: 0 };
  return prisma.attendanceRecord.updateMany({
    where: {
      id: { in: ids },
      status: 'IN_PROGRESS',
      lastPunchOut: null,
    },
    data: {
      status: 'ANOMALY_STALE',
    },
  });
}

export async function findRosterSnapshotForDate(workDate: string) {
  const workDateStartUtc = new Date(`${workDate}T00:00:00+05:30`);
  const workDateEndUtc = new Date(`${workDate}T23:59:59+05:30`);

  const [users, records, shiftAssignments, shifts, roles, designations] = await Promise.all([
    prisma.user.findMany({
      where: {
        isActive: true,
        role: {
          code: { in: [...ALLOWED_ATTENDANCE_ROLES] },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        empId: true,
        alias: true,
        role: {
          select: { id: true, code: true, name: true },
        },
        designation: {
          select: { id: true, code: true, name: true },
        },
      },
      orderBy: [{ empId: 'asc' }, { name: 'asc' }],
    }),
    prisma.attendanceRecord.findMany({
      where: { workDate },
      include: attendanceWithRelations,
    }),
    prisma.employeeShift.findMany({
      where: {
        effectiveFrom: { lte: workDateEndUtc },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: workDateStartUtc } }],
      },
      include: { shift: true },
      orderBy: { effectiveFrom: 'desc' },
    }),
    prisma.shift.findMany({
      where: { isActive: true },
      orderBy: { startTime: 'asc' },
    }),
    prisma.role.findMany({
      where: {
        code: { in: [...ALLOWED_ATTENDANCE_ROLES] },
      },
      select: { code: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.designation.findMany({
      select: { code: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return { users, records, shiftAssignments, shifts, roles, designations };
}

export async function findAttendanceForRegularizationById(id: string) {
  return prisma.attendanceRecord.findUnique({
    where: { id },
    include: attendanceWithRelations,
  });
}

export async function findAttendanceForRegularizationByUserDate(userId: string, workDate: string) {
  return prisma.attendanceRecord.findUnique({
    where: {
      userId_workDate: { userId, workDate },
    },
    include: attendanceWithRelations,
  });
}

export async function findAssignedShiftForUserDate(userId: string, workDate: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: { select: { code: true } } },
  });
  const roleCode = user?.role?.code?.toUpperCase() ?? '';
  if (
    EXCLUDED_SHIFT_ASSIGNMENT_ROLES.includes(
      roleCode as (typeof EXCLUDED_SHIFT_ASSIGNMENT_ROLES)[number]
    )
  ) {
    return null;
  }

  const workDateEndUtc = new Date(`${workDate}T23:59:59+05:30`);
  const workDateStartUtc = new Date(`${workDate}T00:00:00+05:30`);

  const assignment = await prisma.employeeShift.findFirst({
    where: {
      userId,
      effectiveFrom: { lte: workDateEndUtc },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: workDateStartUtc } }],
    },
    orderBy: { effectiveFrom: 'desc' },
    include: { shift: true },
  });

  if (assignment?.shift) {
    return assignment.shift;
  }

  if (
    !DEFAULT_SHIFT_ELIGIBLE_ROLES.includes(
      roleCode as (typeof DEFAULT_SHIFT_ELIGIBLE_ROLES)[number]
    )
  ) {
    return null;
  }

  return prisma.shift.findFirst({
    where: {
      code: DEFAULT_SHIFT_CODE,
      isActive: true,
    },
  });
}

export async function findUserSummaryById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      alias: true,
      role: { select: { code: true, name: true } },
    },
  });
}

export interface RegularizeAttendanceTxParams {
  existingRecordId?: string;
  userId: string;
  shiftId: string | null;
  workDate: string;
  firstPunchIn: Date;
  lastPunchOut: Date | null;
  grossMinutes: number;
  totalBreakMinutes: number;
  netWorkMinutes: number;
  isLate: boolean;
  lateMinutes: number;
  status: AttendanceStatus;
  actorId: string;
  changedByRole?: string;
  source?: 'DIRECT_EDIT' | 'REQUEST_APPROVAL';
  previousValues: Prisma.InputJsonValue;
  reason: string;
  closeOpenBreaksAt?: Date | null;
  breaksReplacement?: Array<{
    id?: string;
    breakStart: Date;
    breakEnd: Date;
    durationMinutes: number;
  }>;
}

export interface AuditFieldDiffEntry {
  category: 'ATTENDANCE' | 'BREAK' | 'LEAVE' | 'LEAVE_BALANCE';
  fieldChanged: string;
  oldValue: string | null;
  newValue: string | null;
}

export function formatBreakRangeForAudit(brk: {
  breakStart: Date | string;
  breakEnd: Date | string | null;
  durationMinutes?: number;
}): string {
  const startLabel = formatISTTime(brk.breakStart);
  const endLabel = brk.breakEnd ? formatISTTime(brk.breakEnd) : '--:--';
  const mins =
    brk.durationMinutes !== undefined
      ? brk.durationMinutes
      : brk.breakEnd
        ? Math.max(
            0,
            Math.round(
              (new Date(brk.breakEnd).getTime() - new Date(brk.breakStart).getTime()) / 60000
            )
          )
        : 0;
  return `${startLabel} -> ${endLabel} (${mins}m)`;
}

export async function writeFieldAuditLogsTx(
  tx: Prisma.TransactionClient,
  params: {
    attendanceRecordId: string | null;
    workDate?: string | null;
    employeeId: string;
    actorId: string;
    changedByRole?: string;
    source: 'DIRECT_EDIT' | 'REQUEST_APPROVAL' | 'REQUEST_REJECTION' | 'CARRY_FORWARD';
    reason: string;
    previousValues: Prisma.InputJsonValue;
    newValues: Prisma.InputJsonValue;
    diffs: AuditFieldDiffEntry[];
  }
) {
  let actorRole = params.changedByRole;
  if (!actorRole) {
    const actor = await tx.user.findUnique({
      where: { id: params.actorId },
      select: { role: { select: { code: true } } },
    });
    actorRole = actor?.role?.code ?? 'ADMIN';
  }

  const effectiveDiffs: AuditFieldDiffEntry[] =
    params.diffs.length > 0
      ? params.diffs
      : [
          {
            category: 'ATTENDANCE',
            fieldChanged: 'Record Regularized',
            oldValue: null,
            newValue: 'Regularized',
          },
        ];

  const createdLogs = [];
  for (const diff of effectiveDiffs) {
    const row = await tx.attendanceAuditLog.create({
      data: {
        attendanceRecordId: params.attendanceRecordId,
        workDate: params.workDate ?? null,
        employeeId: params.employeeId,
        actorId: params.actorId,
        changedByRole: actorRole,
        category: diff.category,
        source: params.source,
        fieldChanged: diff.fieldChanged,
        oldValue: diff.oldValue,
        newValue: diff.newValue,
        previousValues: params.previousValues,
        newValues: params.newValues,
        reason: params.reason,
      },
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            alias: true,
            role: { select: { code: true, name: true } },
          },
        },
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
            alias: true,
            empId: true,
          },
        },
      },
    });
    createdLogs.push(row);
  }

  return createdLogs;
}

function isSameISTMinute(a?: Date | null, b?: Date | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return toISTDateTimeLocal(a) === toISTDateTimeLocal(b);
}

function buildBreakDiffs(
  beforeBreaks: BreakRecord[],
  afterBreaks: BreakRecord[]
): AuditFieldDiffEntry[] {
  const matchedBefore = new Set<number>();
  const matchedAfter = new Set<number>();

  // First pass: match unchanged breaks at minute granularity so adding/removing elsewhere does not shift indices
  for (let ai = 0; ai < afterBreaks.length; ai++) {
    const nextBrk = afterBreaks[ai];
    const bi = beforeBreaks.findIndex(
      (prevBrk, idx) =>
        !matchedBefore.has(idx) &&
        isSameISTMinute(prevBrk.breakStart, nextBrk.breakStart) &&
        isSameISTMinute(prevBrk.breakEnd, nextBrk.breakEnd)
    );
    if (bi !== -1) {
      matchedBefore.add(bi);
      matchedAfter.add(ai);
    }
  }

  const unmatchedBefore = beforeBreaks
    .map((brk, idx) => ({ brk, idx }))
    .filter(({ idx }) => !matchedBefore.has(idx));
  const unmatchedAfter = afterBreaks
    .map((brk, idx) => ({ brk, idx }))
    .filter(({ idx }) => !matchedAfter.has(idx));

  const diffs: AuditFieldDiffEntry[] = [];
  const pairCount = Math.min(unmatchedBefore.length, unmatchedAfter.length);

  for (let p = 0; p < pairCount; p++) {
    const prev = unmatchedBefore[p];
    const next = unmatchedAfter[p];
    diffs.push({
      category: 'BREAK',
      fieldChanged: `Break #${next.idx + 1}`,
      oldValue: formatBreakRangeForAudit(prev.brk),
      newValue: formatBreakRangeForAudit(next.brk),
    });
  }

  for (let p = pairCount; p < unmatchedAfter.length; p++) {
    diffs.push({
      category: 'BREAK',
      fieldChanged: 'Break Added',
      oldValue: 'None',
      newValue: formatBreakRangeForAudit(unmatchedAfter[p].brk),
    });
  }

  for (let p = pairCount; p < unmatchedBefore.length; p++) {
    diffs.push({
      category: 'BREAK',
      fieldChanged: 'Break Removed',
      oldValue: formatBreakRangeForAudit(unmatchedBefore[p].brk),
      newValue: 'Removed',
    });
  }

  return diffs;
}

function buildAttendanceAndBreakDiffs(params: {
  beforeRecord: {
    firstPunchIn: Date;
    lastPunchOut: Date | null;
    totalBreakMinutes: number;
    status: AttendanceStatus;
  } | null;
  afterRecord: {
    firstPunchIn: Date;
    lastPunchOut: Date | null;
    totalBreakMinutes: number;
    status: AttendanceStatus;
  };
  beforeBreaks: BreakRecord[];
  afterBreaks: BreakRecord[];
}): AuditFieldDiffEntry[] {
  const diffs: AuditFieldDiffEntry[] = [];
  const { beforeRecord, afterRecord, beforeBreaks, afterBreaks } = params;
  const breakDiffs = buildBreakDiffs(beforeBreaks, afterBreaks);

  if (!beforeRecord) {
    diffs.push({
      category: 'ATTENDANCE',
      fieldChanged: 'First Punch-In',
      oldValue: 'None',
      newValue: `${afterRecord.firstPunchIn.toISOString()} (${formatISTTime(afterRecord.firstPunchIn)} IST)`,
    });
    if (afterRecord.lastPunchOut) {
      diffs.push({
        category: 'ATTENDANCE',
        fieldChanged: 'Last Punch-Out',
        oldValue: 'None',
        newValue: `${afterRecord.lastPunchOut.toISOString()} (${formatISTTime(afterRecord.lastPunchOut)} IST)`,
      });
    }
    diffs.push({
      category: 'ATTENDANCE',
      fieldChanged: 'Status',
      oldValue: 'OFFLINE',
      newValue: afterRecord.status,
    });
  } else {
    if (!isSameISTMinute(beforeRecord.firstPunchIn, afterRecord.firstPunchIn)) {
      diffs.push({
        category: 'ATTENDANCE',
        fieldChanged: 'First Punch-In',
        oldValue: `${formatISTTime(beforeRecord.firstPunchIn)} IST`,
        newValue: `${formatISTTime(afterRecord.firstPunchIn)} IST`,
      });
    }
    if (!isSameISTMinute(beforeRecord.lastPunchOut, afterRecord.lastPunchOut)) {
      diffs.push({
        category: 'ATTENDANCE',
        fieldChanged: 'Last Punch-Out',
        oldValue: beforeRecord.lastPunchOut ? `${formatISTTime(beforeRecord.lastPunchOut)} IST` : '--:--',
        newValue: afterRecord.lastPunchOut ? `${formatISTTime(afterRecord.lastPunchOut)} IST` : '--:--',
      });
    }
    if (beforeRecord.status !== afterRecord.status) {
      diffs.push({
        category: 'ATTENDANCE',
        fieldChanged: 'Status',
        oldValue: beforeRecord.status,
        newValue: afterRecord.status,
      });
    }
    // Only log Total Break Minutes when no itemized break intervals changed (e.g. manual override)
    if (
      breakDiffs.length === 0 &&
      beforeRecord.totalBreakMinutes !== afterRecord.totalBreakMinutes
    ) {
      diffs.push({
        category: 'BREAK',
        fieldChanged: 'Total Break Minutes',
        oldValue: `${beforeRecord.totalBreakMinutes}m`,
        newValue: `${afterRecord.totalBreakMinutes}m`,
      });
    }
  }

  diffs.push(...breakDiffs);
  return diffs;
}

export async function applyRegularizationTx(
  tx: Prisma.TransactionClient,
  params: RegularizeAttendanceTxParams
) {
  const beforeRecord = params.existingRecordId
    ? await tx.attendanceRecord.findUnique({
        where: { id: params.existingRecordId },
        include: { breaks: { orderBy: { breakStart: 'asc' } } },
      })
    : null;
  const beforeBreaks = beforeRecord?.breaks ?? [];

  let finalBreakMinutes = params.totalBreakMinutes;
  if (params.breaksReplacement !== undefined) {
    finalBreakMinutes = params.breaksReplacement.reduce((s, b) => s + b.durationMinutes, 0);
  }

  if (params.existingRecordId && params.breaksReplacement === undefined && params.closeOpenBreaksAt) {
    const openBreaks = await tx.breakRecord.findMany({
      where: {
        attendanceRecordId: params.existingRecordId,
        breakEnd: null,
      },
    });

    for (const brk of openBreaks) {
      const duration = Math.max(
        0,
        Math.round((params.closeOpenBreaksAt.getTime() - brk.breakStart.getTime()) / 60000)
      );
      await tx.breakRecord.update({
        where: { id: brk.id },
        data: {
          breakEnd: params.closeOpenBreaksAt,
          durationMinutes: duration,
        },
      });
    }
  }

  const finalNetMinutes =
    params.lastPunchOut !== null
      ? Math.max(0, params.grossMinutes - finalBreakMinutes)
      : 0;

  let record = params.existingRecordId
    ? await tx.attendanceRecord.update({
        where: { id: params.existingRecordId },
        data: {
          shiftId: params.shiftId,
          firstPunchIn: params.firstPunchIn,
          lastPunchOut: params.lastPunchOut,
          grossMinutes: params.grossMinutes,
          totalBreakMinutes: finalBreakMinutes,
          netWorkMinutes: finalNetMinutes,
          isLate: params.isLate,
          lateMinutes: params.lateMinutes,
          status: params.status,
          isRegularized: true,
        },
        include: attendanceWithRelations,
      })
    : await tx.attendanceRecord.create({
        data: {
          userId: params.userId,
          shiftId: params.shiftId,
          workDate: params.workDate,
          firstPunchIn: params.firstPunchIn,
          lastPunchOut: params.lastPunchOut,
          grossMinutes: params.grossMinutes,
          totalBreakMinutes: finalBreakMinutes,
          netWorkMinutes: finalNetMinutes,
          isLate: params.isLate,
          lateMinutes: params.lateMinutes,
          status: params.status,
          isRegularized: true,
        },
        include: attendanceWithRelations,
      });

  if (params.breaksReplacement !== undefined) {
    await tx.breakRecord.deleteMany({
      where: { attendanceRecordId: record.id },
    });
    if (params.breaksReplacement.length > 0) {
      await tx.breakRecord.createMany({
        data: params.breaksReplacement.map((b) => ({
          attendanceRecordId: record.id,
          breakStart: b.breakStart,
          breakEnd: b.breakEnd,
          durationMinutes: b.durationMinutes,
        })),
      });
    }
    record = await tx.attendanceRecord.findUniqueOrThrow({
      where: { id: record.id },
      include: attendanceWithRelations,
    });
  }

  const newValues: Prisma.InputJsonValue = {
    id: record.id,
    workDate: record.workDate,
    firstPunchIn: record.firstPunchIn.toISOString(),
    lastPunchOut: record.lastPunchOut ? record.lastPunchOut.toISOString() : null,
    grossMinutes: record.grossMinutes,
    totalBreakMinutes: record.totalBreakMinutes,
    netWorkMinutes: record.netWorkMinutes,
    isLate: record.isLate,
    lateMinutes: record.lateMinutes,
    status: record.status,
    isRegularized: record.isRegularized,
    breaks: record.breaks.map((b) => ({
      id: b.id,
      breakStart: b.breakStart.toISOString(),
      breakEnd: b.breakEnd ? b.breakEnd.toISOString() : null,
      durationMinutes: b.durationMinutes,
    })),
  };

  const diffs = buildAttendanceAndBreakDiffs({
    beforeRecord,
    afterRecord: record,
    beforeBreaks,
    afterBreaks: record.breaks,
  });

  const auditLogs = await writeFieldAuditLogsTx(tx, {
    attendanceRecordId: record.id,
    workDate: record.workDate,
    employeeId: params.userId,
    actorId: params.actorId,
    changedByRole: params.changedByRole,
    source: params.source ?? 'DIRECT_EDIT',
    reason: params.reason,
    previousValues: params.previousValues,
    newValues,
    diffs,
  });

  return { record, auditLog: auditLogs[0], auditLogs };
}

export async function regularizeAttendanceInTransaction(params: RegularizeAttendanceTxParams) {
  return prisma.$transaction((tx) => applyRegularizationTx(tx, params));
}

export async function findAuditLogsByAttendanceId(attendanceRecordId: string) {
  return prisma.attendanceAuditLog.findMany({
    where: { attendanceRecordId },
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          email: true,
          alias: true,
          role: { select: { code: true, name: true } },
        },
      },
      employee: {
        select: { id: true, name: true, email: true, alias: true, empId: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findAuditLogsLedger(filters?: {
  employeeId?: string;
  actorId?: string;
  category?: string;
  categories?: string[];
  workDate?: string;
  limit?: number;
}) {
  return prisma.attendanceAuditLog.findMany({
    where: {
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.actorId ? { actorId: filters.actorId } : {}),
      ...(filters?.category
        ? { category: filters.category }
        : filters?.categories && filters.categories.length > 0
          ? { category: { in: filters.categories } }
          : {}),
      ...(filters?.workDate
        ? {
            OR: [
              { workDate: filters.workDate },
              { attendanceRecord: { workDate: filters.workDate } },
            ],
          }
        : {}),
    },
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          email: true,
          alias: true,
          role: { select: { code: true, name: true } },
        },
      },
      employee: {
        select: { id: true, name: true, email: true, alias: true, empId: true },
      },
      attendanceRecord: {
        select: { id: true, workDate: true, status: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
    take: filters?.limit ?? 150,
  });
}
