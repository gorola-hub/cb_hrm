import { prisma } from '@/lib/prisma';
import {
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
  EXCLUDED_SHIFT_ASSIGNMENT_ROLES,
} from '@/lib/constants';
import { ensureDefaultShiftAssignments } from '@/repository/shift.repository';
import { AttendanceStatus } from '@prisma/client';

export async function findActiveAttendanceByUserId(userId: string) {
  return prisma.attendanceRecord.findFirst({
    where: {
      userId,
      status: 'IN_PROGRESS',
    },
    include: {
      shift: true,
      breaks: {
        orderBy: { breakStart: 'asc' },
      },
    },
  });
}

export async function markAttendanceRecordAsStale(id: string) {
  return prisma.attendanceRecord.updateMany({
    where: {
      id,
      status: 'IN_PROGRESS',
      lastPunchOut: null,
    },
    data: {
      status: 'ANOMALY_STALE',
    },
  });
}

export async function findAttendanceByUserIdAndWorkDate(userId: string, workDate: string) {
  return prisma.attendanceRecord.findUnique({
    where: {
      userId_workDate: {
        userId,
        workDate,
      },
    },
    include: {
      shift: true,
      breaks: {
        orderBy: { breakStart: 'asc' },
      },
    },
  });
}

export async function getUserActiveShift(userId: string, referenceTime: Date = new Date()) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: { select: { code: true } },
    },
  });
  const roleCode = user?.role?.code?.toUpperCase() ?? '';
  if (
    EXCLUDED_SHIFT_ASSIGNMENT_ROLES.includes(
      roleCode as (typeof EXCLUDED_SHIFT_ASSIGNMENT_ROLES)[number]
    )
  ) {
    return null;
  }

  const assignment = await prisma.employeeShift.findFirst({
    where: {
      userId,
      effectiveFrom: { lte: referenceTime },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: referenceTime } }],
    },
    orderBy: { effectiveFrom: 'desc' },
    include: {
      shift: true,
    },
  });

  if (assignment?.shift) {
    return assignment.shift;
  }

  // Auto-default SHIFT_1830 applies strictly to DEFAULT_SHIFT_ELIGIBLE_ROLES (BROKER, ADMIN)
  if (
    !DEFAULT_SHIFT_ELIGIBLE_ROLES.includes(
      roleCode as (typeof DEFAULT_SHIFT_ELIGIBLE_ROLES)[number]
    )
  ) {
    return null;
  }

  // Persist default SHIFT_1830 row if eligible employee has no shift rows yet
  const provisionedCount = await ensureDefaultShiftAssignments([userId]);
  if (provisionedCount > 0) {
    const provisioned = await prisma.employeeShift.findFirst({
      where: {
        userId,
        effectiveFrom: { lte: referenceTime },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: referenceTime } }],
      },
      orderBy: { effectiveFrom: 'desc' },
      include: { shift: true },
    });
    if (provisioned?.shift) {
      return provisioned.shift;
    }
  }

  return prisma.shift.findFirst({
    where: {
      code: DEFAULT_SHIFT_CODE,
      isActive: true,
    },
  });
}

export async function createAttendanceRecord(data: {
  userId: string;
  shiftId?: string | null;
  workDate: string;
  firstPunchIn: Date;
  isLate: boolean;
  lateMinutes: number;
  status: AttendanceStatus;
}) {
  return prisma.attendanceRecord.create({
    data: {
      userId: data.userId,
      shiftId: data.shiftId,
      workDate: data.workDate,
      firstPunchIn: data.firstPunchIn,
      isLate: data.isLate,
      lateMinutes: data.lateMinutes,
      status: data.status,
    },
    include: {
      shift: true,
      breaks: true,
    },
  });
}

export async function overrideLeaveAttendanceOnPunchIn(
  id: string,
  data: {
    shiftId?: string | null;
    firstPunchIn: Date;
    isLate: boolean;
    lateMinutes: number;
  }
) {
  return prisma.attendanceRecord.update({
    where: { id },
    data: {
      shiftId: data.shiftId ?? null,
      firstPunchIn: data.firstPunchIn,
      lastPunchOut: null,
      grossMinutes: 0,
      totalBreakMinutes: 0,
      netWorkMinutes: 0,
      isLate: data.isLate,
      lateMinutes: data.lateMinutes,
      status: 'IN_PROGRESS',
    },
    include: {
      shift: true,
      breaks: true,
    },
  });
}

export async function closeAttendanceRecord(
  id: string,
  data: {
    lastPunchOut: Date;
    grossMinutes: number;
    totalBreakMinutes: number;
    netWorkMinutes: number;
    status: AttendanceStatus;
  }
) {
  return prisma.attendanceRecord.update({
    where: { id },
    data: {
      lastPunchOut: data.lastPunchOut,
      grossMinutes: data.grossMinutes,
      totalBreakMinutes: data.totalBreakMinutes,
      netWorkMinutes: data.netWorkMinutes,
      status: data.status,
    },
    include: {
      shift: true,
      breaks: true,
    },
  });
}

export async function findMonthlyAttendanceByUserId(
  userId: string,
  startWorkDate: string,
  endWorkDate: string
) {
  return prisma.attendanceRecord.findMany({
    where: {
      userId,
      workDate: {
        gte: startWorkDate,
        lte: endWorkDate,
      },
    },
    include: {
      shift: true,
      breaks: {
        orderBy: { breakStart: 'asc' },
      },
    },
    orderBy: { workDate: 'asc' },
  });
}

