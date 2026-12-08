import { prisma } from '@/lib/prisma';
import { getFinancialYearDateRange } from '@/lib/dateUtils';
import { LeaveStatus } from '@prisma/client';
import { writeFieldAuditLogsTx } from '@/repository/adminAttendance.repository';

const leaveInclude = {
  leaveType: {
    select: {
      id: true,
      code: true,
      name: true,
      defaultAnnualDays: true,
      allowCarryForward: true,
      maxCarryForwardDays: true,
      isPaid: true,
      isActive: true,
    },
  },
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      empId: true,
      alias: true,
      role: {
        select: {
          code: true,
          name: true,
        },
      },
      designation: {
        select: {
          name: true,
        },
      },
    },
  },
  reviewer: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
};

export async function findOverlappingLeaves(userId: string, startDate: string, endDate: string) {
  return prisma.leaveRequest.findMany({
    where: {
      userId,
      status: {
        in: ['PENDING', 'APPROVED'],
      },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });
}

export async function findActiveUserLeaveRequestsForYear(userId: string, fyStartYear: number) {
  const { startDate: fyStart, endDate: fyEnd } = getFinancialYearDateRange(fyStartYear);
  return prisma.leaveRequest.findMany({
    where: {
      userId,
      status: {
        in: ['PENDING', 'APPROVED'],
      },
      startDate: { lte: fyEnd },
      endDate: { gte: fyStart },
    },
    select: {
      id: true,
      leaveTypeId: true,
      startDate: true,
      endDate: true,
      totalDays: true,
      status: true,
    },
  });
}

export async function createLeaveRequest(data: {
  userId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
}) {
  return prisma.leaveRequest.create({
    data: {
      userId: data.userId,
      leaveTypeId: data.leaveTypeId,
      startDate: data.startDate,
      endDate: data.endDate,
      totalDays: data.totalDays,
      reason: data.reason,
      status: 'PENDING',
    },
    include: leaveInclude,
  });
}

export async function findLeavesByUserId(userId: string) {
  return prisma.leaveRequest.findMany({
    where: { userId },
    include: leaveInclude,
    orderBy: { createdAt: 'desc' },
  });
}

export async function findLeaveById(id: string) {
  return prisma.leaveRequest.findUnique({
    where: { id },
    include: leaveInclude,
  });
}

export async function findAllLeaves(status?: LeaveStatus) {
  return prisma.leaveRequest.findMany({
    where: status ? { status } : undefined,
    include: leaveInclude,
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function countPendingLeaves() {
  return prisma.leaveRequest.count({
    where: { status: 'PENDING' },
  });
}

export async function cancelLeaveRequest(id: string) {
  return prisma.leaveRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
    include: leaveInclude,
  });
}

export async function approveLeaveInTransaction(
  id: string,
  actorId: string,
  workDates: string[],
  adminNotes?: string
) {
  return prisma.$transaction(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: actorId },
      select: { role: { select: { code: true } } },
    });
    const changedByRole = actor?.role?.code ?? 'ADMIN';

    const updatedLeave = await tx.leaveRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedBy: actorId,
        reviewedAt: new Date(),
        adminNotes: adminNotes ?? null,
      },
      include: leaveInclude,
    });

    for (const workDate of workDates) {
      const existing = await tx.attendanceRecord.findUnique({
        where: {
          userId_workDate: {
            userId: updatedLeave.userId,
            workDate,
          },
        },
      });

      if (!existing) {
        await tx.attendanceRecord.create({
          data: {
            userId: updatedLeave.userId,
            workDate,
            firstPunchIn: new Date(`${workDate}T00:00:00+05:30`),
            status: 'LV',
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            isLate: false,
            lateMinutes: 0,
          },
        });
      } else if (existing.status === 'A' || existing.status === 'WO' || existing.status === 'LV') {
        await tx.attendanceRecord.update({
          where: { id: existing.id },
          data: { status: 'LV' },
        });
      }
    }

    const oldSummary = `PENDING (${updatedLeave.leaveType.code}: ${updatedLeave.startDate} -> ${updatedLeave.endDate}, ${workDates.length}d)`;
    await writeFieldAuditLogsTx(tx, {
      attendanceRecordId: null,
      workDate: updatedLeave.startDate,
      employeeId: updatedLeave.userId,
      actorId,
      changedByRole,
      source: 'REQUEST_APPROVAL',
      reason: adminNotes?.trim() || 'Leave request approved',
      previousValues: {
        status: 'PENDING',
        leaveType: updatedLeave.leaveType.code,
        startDate: updatedLeave.startDate,
        endDate: updatedLeave.endDate,
        workingDays: workDates.length,
      },
      newValues: {
        status: 'APPROVED',
        reviewedBy: actorId,
        adminNotes: adminNotes ?? null,
      },
      diffs: [
        {
          category: 'LEAVE',
          fieldChanged: 'Status',
          oldValue: oldSummary,
          newValue: 'APPROVED',
        },
      ],
    });

    return updatedLeave;
  });
}

export async function rejectLeaveRequest(
  id: string,
  actorId: string,
  adminNotes: string,
  workDatesCount?: number
) {
  return prisma.$transaction(async (tx) => {
    const actor = await tx.user.findUnique({
      where: { id: actorId },
      select: { role: { select: { code: true } } },
    });
    const changedByRole = actor?.role?.code ?? 'ADMIN';

    const updatedLeave = await tx.leaveRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: actorId,
        reviewedAt: new Date(),
        adminNotes,
      },
      include: leaveInclude,
    });

    const dayLabel = workDatesCount !== undefined ? `, ${workDatesCount}d` : '';
    const oldSummary = `PENDING (${updatedLeave.leaveType.code}: ${updatedLeave.startDate} -> ${updatedLeave.endDate}${dayLabel})`;
    await writeFieldAuditLogsTx(tx, {
      attendanceRecordId: null,
      workDate: updatedLeave.startDate,
      employeeId: updatedLeave.userId,
      actorId,
      changedByRole,
      source: 'REQUEST_REJECTION',
      reason: adminNotes,
      previousValues: {
        status: 'PENDING',
        leaveType: updatedLeave.leaveType.code,
        startDate: updatedLeave.startDate,
        endDate: updatedLeave.endDate,
        ...(workDatesCount !== undefined ? { workingDays: workDatesCount } : {}),
      },
      newValues: {
        status: 'REJECTED',
        reviewedBy: actorId,
        adminNotes,
      },
      diffs: [
        {
          category: 'LEAVE',
          fieldChanged: 'Status',
          oldValue: oldSummary,
          newValue: 'REJECTED',
        },
      ],
    });

    return updatedLeave;
  });
}

export async function findUserRoleCodeById(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: {
        select: { code: true },
      },
    },
  });
  return user?.role?.code ?? null;
}
