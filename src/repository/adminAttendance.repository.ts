import { prisma } from '@/lib/prisma';
import {
  ALLOWED_ATTENDANCE_ROLES,
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
  EXCLUDED_SHIFT_ASSIGNMENT_ROLES,
} from '@/lib/constants';
import { AttendanceStatus, Prisma } from '@prisma/client';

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
  adminId: string;
  previousValues: Prisma.InputJsonValue;
  reason: string;
  closeOpenBreaksAt?: Date | null;
}

export async function applyRegularizationTx(
  tx: Prisma.TransactionClient,
  params: RegularizeAttendanceTxParams
) {
  const finalBreakMinutes = params.totalBreakMinutes;

  if (params.existingRecordId && params.closeOpenBreaksAt) {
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

  const record = params.existingRecordId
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
  };

  const auditLog = await tx.attendanceAuditLog.create({
    data: {
      attendanceRecordId: record.id,
      adminId: params.adminId,
      previousValues: params.previousValues,
      newValues,
      reason: params.reason,
    },
    include: {
      admin: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  return { record, auditLog };
}

export async function regularizeAttendanceInTransaction(params: RegularizeAttendanceTxParams) {
  return prisma.$transaction((tx) => applyRegularizationTx(tx, params));
}

export async function findAuditLogsByAttendanceId(attendanceRecordId: string) {
  return prisma.attendanceAuditLog.findMany({
    where: { attendanceRecordId },
    include: {
      admin: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}
