import { prisma } from '@/lib/prisma';
import {
  AttendanceStatus,
  BreakRegularizationAction,
  Prisma,
  RegularizationStatus,
} from '@prisma/client';
import {
  formatBreakRangeForAudit,
  writeFieldAuditLogsTx,
} from '@/repository/adminAttendance.repository';
import { evaluateAttendanceStatus, formatISTTime } from '@/lib/dateUtils';

const breakRegularizationInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      empId: true,
      alias: true,
      role: { select: { code: true, name: true } },
    },
  },
  attendanceRecord: {
    include: {
      shift: true,
      breaks: {
        orderBy: { breakStart: 'asc' as const },
      },
    },
  },
  breakRecord: true,
  reviewer: {
    select: {
      id: true,
      name: true,
      email: true,
      alias: true,
    },
  },
};

export async function findPendingBreakRegularization(params: {
  userId: string;
  attendanceRecordId: string;
  breakRecordId?: string | null;
}) {
  return prisma.breakRegularizationRequest.findFirst({
    where: {
      userId: params.userId,
      attendanceRecordId: params.attendanceRecordId,
      status: 'PENDING',
      ...(params.breakRecordId ? { breakRecordId: params.breakRecordId } : {}),
    },
  });
}

export async function createBreakRegularizationRequest(data: {
  userId: string;
  attendanceRecordId: string;
  breakRecordId: string | null;
  workDate: string;
  action: BreakRegularizationAction;
  requestedBreakStart: Date | null;
  requestedBreakEnd: Date | null;
  reason: string;
}) {
  return prisma.breakRegularizationRequest.create({
    data: {
      userId: data.userId,
      attendanceRecordId: data.attendanceRecordId,
      breakRecordId: data.breakRecordId,
      workDate: data.workDate,
      action: data.action,
      requestedBreakStart: data.requestedBreakStart,
      requestedBreakEnd: data.requestedBreakEnd,
      reason: data.reason,
      status: 'PENDING',
    },
    include: breakRegularizationInclude,
  });
}

export async function findBreakRegularizationsByUserId(userId: string) {
  return prisma.breakRegularizationRequest.findMany({
    where: { userId },
    include: breakRegularizationInclude,
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function findBreakRegularizationById(id: string) {
  return prisma.breakRegularizationRequest.findUnique({
    where: { id },
    include: breakRegularizationInclude,
  });
}

export async function findAllBreakRegularizations(options?: {
  status?: RegularizationStatus;
  limit?: number;
}) {
  return prisma.breakRegularizationRequest.findMany({
    where: options?.status ? { status: options.status } : undefined,
    include: breakRegularizationInclude,
    orderBy: [{ createdAt: 'desc' }],
    ...(options?.limit ? { take: options.limit } : {}),
  });
}

export async function countPendingBreakRegularizations() {
  return prisma.breakRegularizationRequest.count({
    where: { status: 'PENDING' },
  });
}

export async function cancelBreakRegularizationRequest(id: string) {
  return prisma.breakRegularizationRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
    include: breakRegularizationInclude,
  });
}

export async function rejectBreakRegularizationRequestRecord(
  id: string,
  adminId: string,
  adminNotes: string
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.breakRegularizationRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: adminId,
        reviewedAt: new Date(),
        adminNotes,
      },
      include: breakRegularizationInclude,
    });

    const requestedSummary =
      request.action === 'DELETE'
        ? 'PENDING (DELETE)'
        : `PENDING (${request.action}: ${formatISTTime(request.requestedBreakStart)} -> ${formatISTTime(request.requestedBreakEnd)})`;

    await writeFieldAuditLogsTx(tx, {
      attendanceRecordId: request.attendanceRecordId,
      workDate: request.workDate,
      employeeId: request.userId,
      actorId: adminId,
      source: 'REQUEST_REJECTION',
      reason: adminNotes,
      previousValues: {
        requestId: request.id,
        workDate: request.workDate,
        action: request.action,
        status: 'PENDING',
        requestedBreakStart: request.requestedBreakStart?.toISOString() ?? null,
        requestedBreakEnd: request.requestedBreakEnd?.toISOString() ?? null,
      },
      newValues: {
        requestId: request.id,
        workDate: request.workDate,
        status: 'REJECTED',
        adminNotes,
      },
      diffs: [
        {
          category: 'BREAK',
          fieldChanged: 'Break Regularization Request',
          oldValue: requestedSummary,
          newValue: 'REJECTED',
        },
      ],
    });

    return request;
  });
}

export async function approveBreakRegularizationInTransaction(params: {
  requestId: string;
  attendanceRecordId: string;
  employeeId: string;
  adminId: string;
  adminNotes: string | null;
  action: BreakRegularizationAction;
  breakRecordId: string | null;
  breakStart: Date | null;
  breakEnd: Date | null;
  durationMinutes: number;
  reason: string;
}) {
  return prisma.$transaction(async (tx) => {
    const beforeAtt = await tx.attendanceRecord.findUniqueOrThrow({
      where: { id: params.attendanceRecordId },
      include: { breaks: { orderBy: { breakStart: 'asc' } } },
    });

    const previousValues: Prisma.InputJsonValue = {
      id: beforeAtt.id,
      workDate: beforeAtt.workDate,
      totalBreakMinutes: beforeAtt.totalBreakMinutes,
      netWorkMinutes: beforeAtt.netWorkMinutes,
      status: beforeAtt.status,
      isRegularized: beforeAtt.isRegularized,
      breaks: beforeAtt.breaks.map((b) => ({
        id: b.id,
        breakStart: b.breakStart.toISOString(),
        breakEnd: b.breakEnd ? b.breakEnd.toISOString() : null,
        durationMinutes: b.durationMinutes,
      })),
    };

    const diffs: Array<{
      category: 'ATTENDANCE' | 'BREAK';
      fieldChanged: string;
      oldValue: string | null;
      newValue: string | null;
    }> = [];

    if (params.action === 'ADD' && params.breakStart && params.breakEnd) {
      await tx.breakRecord.create({
        data: {
          attendanceRecordId: params.attendanceRecordId,
          breakStart: params.breakStart,
          breakEnd: params.breakEnd,
          durationMinutes: params.durationMinutes,
        },
      });
      diffs.push({
        category: 'BREAK',
        fieldChanged: 'Break Added',
        oldValue: 'None',
        newValue: formatBreakRangeForAudit({
          breakStart: params.breakStart,
          breakEnd: params.breakEnd,
          durationMinutes: params.durationMinutes,
        }),
      });
    } else if (params.action === 'EDIT' && params.breakRecordId && params.breakStart && params.breakEnd) {
      const existingBreak = beforeAtt.breaks.find((b) => b.id === params.breakRecordId);
      await tx.breakRecord.update({
        where: { id: params.breakRecordId },
        data: {
          breakStart: params.breakStart,
          breakEnd: params.breakEnd,
          durationMinutes: params.durationMinutes,
        },
      });
      diffs.push({
        category: 'BREAK',
        fieldChanged: 'Break Edited',
        oldValue: existingBreak ? formatBreakRangeForAudit(existingBreak) : null,
        newValue: formatBreakRangeForAudit({
          breakStart: params.breakStart,
          breakEnd: params.breakEnd,
          durationMinutes: params.durationMinutes,
        }),
      });
    } else if (params.action === 'DELETE' && params.breakRecordId) {
      const existingBreak = beforeAtt.breaks.find((b) => b.id === params.breakRecordId);
      await tx.breakRecord.delete({
        where: { id: params.breakRecordId },
      });
      diffs.push({
        category: 'BREAK',
        fieldChanged: 'Break Removed',
        oldValue: existingBreak ? formatBreakRangeForAudit(existingBreak) : params.breakRecordId,
        newValue: 'Removed',
      });
    }

    const updatedBreaks = await tx.breakRecord.findMany({
      where: { attendanceRecordId: params.attendanceRecordId },
      orderBy: { breakStart: 'asc' },
    });

    const newTotalBreakMinutes = updatedBreaks.reduce((s, b) => s + b.durationMinutes, 0);
    const hasPunchOut = beforeAtt.lastPunchOut !== null;
    const newNetWorkMinutes = hasPunchOut
      ? Math.max(0, beforeAtt.grossMinutes - newTotalBreakMinutes)
      : 0;

    let newStatus: AttendanceStatus = beforeAtt.status;
    if (hasPunchOut && (beforeAtt.status === 'P' || beforeAtt.status === 'HD' || beforeAtt.status === 'A')) {
      newStatus = evaluateAttendanceStatus(beforeAtt.grossMinutes);
    }

    const updatedAtt = await tx.attendanceRecord.update({
      where: { id: params.attendanceRecordId },
      data: {
        totalBreakMinutes: newTotalBreakMinutes,
        netWorkMinutes: newNetWorkMinutes,
        status: newStatus,
        isRegularized: true,
      },
      include: {
        shift: true,
        breaks: { orderBy: { breakStart: 'asc' } },
      },
    });

    if (beforeAtt.status !== updatedAtt.status) {
      diffs.push({
        category: 'ATTENDANCE',
        fieldChanged: 'Status',
        oldValue: beforeAtt.status,
        newValue: updatedAtt.status,
      });
    }

    const newValues: Prisma.InputJsonValue = {
      id: updatedAtt.id,
      workDate: updatedAtt.workDate,
      totalBreakMinutes: updatedAtt.totalBreakMinutes,
      netWorkMinutes: updatedAtt.netWorkMinutes,
      status: updatedAtt.status,
      isRegularized: updatedAtt.isRegularized,
      breaks: updatedAtt.breaks.map((b) => ({
        id: b.id,
        breakStart: b.breakStart.toISOString(),
        breakEnd: b.breakEnd ? b.breakEnd.toISOString() : null,
        durationMinutes: b.durationMinutes,
      })),
    };

    const auditLogs = await writeFieldAuditLogsTx(tx, {
      attendanceRecordId: updatedAtt.id,
      workDate: updatedAtt.workDate,
      employeeId: params.employeeId,
      actorId: params.adminId,
      source: 'REQUEST_APPROVAL',
      reason: params.reason,
      previousValues,
      newValues,
      diffs,
    });

    const request = await tx.breakRegularizationRequest.update({
      where: { id: params.requestId },
      data: {
        status: 'APPROVED',
        reviewedBy: params.adminId,
        reviewedAt: new Date(),
        adminNotes: params.adminNotes,
        ...(params.breakStart ? { requestedBreakStart: params.breakStart } : {}),
        ...(params.breakEnd ? { requestedBreakEnd: params.breakEnd } : {}),
      },
      include: breakRegularizationInclude,
    });

    return {
      request,
      record: updatedAtt,
      auditLog: auditLogs[0],
      auditLogs,
    };
  });
}
