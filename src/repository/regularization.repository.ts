import { prisma } from '@/lib/prisma';
import { RegularizationStatus } from '@prisma/client';
import { formatISTTime } from '@/lib/dateUtils';
import {
  applyRegularizationTx,
  RegularizeAttendanceTxParams,
  writeFieldAuditLogsTx,
} from '@/repository/adminAttendance.repository';

const regularizationInclude = {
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
  reviewer: {
    select: {
      id: true,
      name: true,
      email: true,
      alias: true,
    },
  },
};

export async function findPendingRegularizationByUserAndDate(userId: string, workDate: string) {
  return prisma.regularizationRequest.findFirst({
    where: {
      userId,
      workDate,
      status: 'PENDING',
    },
  });
}

export async function createRegularizationRequest(data: {
  userId: string;
  attendanceRecordId: string | null;
  workDate: string;
  requestedPunchIn: Date;
  requestedPunchOut: Date;
  reason: string;
}) {
  return prisma.regularizationRequest.create({
    data: {
      userId: data.userId,
      attendanceRecordId: data.attendanceRecordId,
      workDate: data.workDate,
      requestedPunchIn: data.requestedPunchIn,
      requestedPunchOut: data.requestedPunchOut,
      reason: data.reason,
      status: 'PENDING',
    },
    include: regularizationInclude,
  });
}

export async function findRegularizationsByUserId(userId: string) {
  return prisma.regularizationRequest.findMany({
    where: { userId },
    include: regularizationInclude,
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function findRegularizationById(id: string) {
  return prisma.regularizationRequest.findUnique({
    where: { id },
    include: regularizationInclude,
  });
}

export async function findAllRegularizations(options?: {
  status?: RegularizationStatus;
  limit?: number;
}) {
  return prisma.regularizationRequest.findMany({
    where: options?.status ? { status: options.status } : undefined,
    include: regularizationInclude,
    orderBy: [{ createdAt: 'desc' }],
    ...(options?.limit ? { take: options.limit } : {}),
  });
}

export async function countPendingRegularizations() {
  return prisma.regularizationRequest.count({
    where: { status: 'PENDING' },
  });
}

export async function cancelRegularizationRequest(id: string) {
  return prisma.regularizationRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
    include: regularizationInclude,
  });
}

export async function rejectRegularizationRequestRecord(
  id: string,
  adminId: string,
  adminNotes: string
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.regularizationRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: adminId,
        reviewedAt: new Date(),
        adminNotes,
      },
      include: regularizationInclude,
    });

    await writeFieldAuditLogsTx(tx, {
      attendanceRecordId: request.attendanceRecordId ?? null,
      workDate: request.workDate,
      employeeId: request.userId,
      actorId: adminId,
      source: 'REQUEST_REJECTION',
      reason: adminNotes,
      previousValues: {
        requestId: request.id,
        workDate: request.workDate,
        status: 'PENDING',
        requestedPunchIn: request.requestedPunchIn.toISOString(),
        requestedPunchOut: request.requestedPunchOut.toISOString(),
      },
      newValues: {
        requestId: request.id,
        workDate: request.workDate,
        status: 'REJECTED',
        adminNotes,
      },
      diffs: [
        {
          category: 'ATTENDANCE',
          fieldChanged: 'Regularization Request',
          oldValue: `PENDING (${formatISTTime(request.requestedPunchIn)} -> ${formatISTTime(request.requestedPunchOut)})`,
          newValue: 'REJECTED',
        },
      ],
    });

    return request;
  });
}

export async function approveRegularizationInTransaction(params: {
  requestId: string;
  adminId: string;
  adminNotes?: string | null;
  regularizationTx: RegularizeAttendanceTxParams;
}) {
  return prisma.$transaction(async (tx) => {
    const { record, auditLog } = await applyRegularizationTx(tx, params.regularizationTx);

    const request = await tx.regularizationRequest.update({
      where: { id: params.requestId },
      data: {
        status: 'APPROVED',
        reviewedBy: params.adminId,
        reviewedAt: new Date(),
        adminNotes: params.adminNotes ?? null,
        attendanceRecordId: record.id,
      },
      include: regularizationInclude,
    });

    return { request, record, auditLog };
  });
}
