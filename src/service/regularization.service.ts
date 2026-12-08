import { AttendanceStatus, RegularizationStatus } from '@prisma/client';
import { getISTDateString } from '@/lib/dateUtils';
import { findAttendanceForRegularizationByUserDate } from '@/repository/adminAttendance.repository';
import { countPendingBreakRegularizations } from '@/repository/breakRegularization.repository';
import {
  approveRegularizationInTransaction,
  cancelRegularizationRequest,
  countPendingRegularizations,
  createRegularizationRequest,
  findAllRegularizations,
  findPendingRegularizationByUserAndDate,
  findRegularizationById,
  findRegularizationsByUserId,
  rejectRegularizationRequestRecord,
} from '@/repository/regularization.repository';
import { prepareRegularizationTx } from '@/service/adminAttendance.service';
import { isNonAdminSelfAction } from '@/service/permission.service';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface SubmitRegularizationInput {
  workDate: string;
  requestedPunchIn: string | Date;
  requestedPunchOut: string | Date;
  reason: string;
}

function parseTimestamp(value: string | Date | undefined | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Submits an employee regularization request for a past/current workDate (BR-REG-002).
 */
export async function submitRegularizationRequest(
  userId: string,
  input: SubmitRegularizationInput,
  referenceTime: Date = new Date()
) {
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

  const todayIST = getISTDateString(referenceTime);
  if (input.workDate > todayIST) {
    return {
      success: false as const,
      error: {
        code: 'REG_FUTURE_DATE_FORBIDDEN',
        message: 'Cannot submit a regularization request for a future date.',
        status: 400,
      },
    };
  }

  const trimmedReason = (input.reason ?? '').trim();
  if (!trimmedReason) {
    return {
      success: false as const,
      error: {
        code: 'REG_EMPTY_REASON',
        message: 'A valid reason is required when submitting or rejecting a regularization request.',
        status: 400,
      },
    };
  }

  const punchIn = parseTimestamp(input.requestedPunchIn);
  const punchOut = parseTimestamp(input.requestedPunchOut);
  if (!punchIn || !punchOut || punchOut.getTime() <= punchIn.getTime()) {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_TIME_RANGE',
        message: 'Proposed punch-out time must be later than punch-in time.',
        status: 400,
      },
    };
  }

  const existingPending = await findPendingRegularizationByUserAndDate(userId, input.workDate);
  if (existingPending) {
    return {
      success: false as const,
      error: {
        code: 'REG_DUPLICATE_PENDING',
        message: 'You already have a pending regularization request for this date.',
        status: 409,
      },
    };
  }

  const existingAttendance = await findAttendanceForRegularizationByUserDate(
    userId,
    input.workDate
  );

  if (existingAttendance?.status === 'IN_PROGRESS') {
    return {
      success: false as const,
      error: {
        code: 'ATT_SHIFT_STILL_ACTIVE',
        message:
          'Active shifts cannot use attendance regularization. Use Break Regularization for mid-shift break corrections.',
        status: 400,
      },
    };
  }

  const request = await createRegularizationRequest({
    userId,
    attendanceRecordId: existingAttendance?.id ?? null,
    workDate: input.workDate,
    requestedPunchIn: punchIn,
    requestedPunchOut: punchOut,
    reason: trimmedReason,
  });

  return {
    success: true as const,
    request,
  };
}

export async function getMyRegularizations(userId: string) {
  return findRegularizationsByUserId(userId);
}

export async function cancelMyRegularization(userId: string, requestId: string) {
  const existing = await findRegularizationById(requestId);
  if (!existing) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Regularization request not found.',
        status: 404,
      },
    };
  }

  if (existing.userId !== userId) {
    return {
      success: false as const,
      error: {
        code: 'REG_FORBIDDEN',
        message: 'You are not authorized to modify this regularization request.',
        status: 403,
      },
    };
  }

  if (existing.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending regularization requests can be modified.',
        status: 400,
      },
    };
  }

  const request = await cancelRegularizationRequest(requestId);
  return {
    success: true as const,
    request,
  };
}

export async function listAdminRegularizations(status?: RegularizationStatus) {
  const [requests, pendingCount] = await Promise.all([
    findAllRegularizations(status ? { status } : undefined),
    countPendingRegularizations(),
  ]);
  return { requests, pendingCount };
}

export async function getPendingRegularizationCount() {
  const [attPending, brkPending] = await Promise.all([
    countPendingRegularizations(),
    countPendingBreakRegularizations(),
  ]);
  return attPending + brkPending;
}

export async function approveRegularizationRequest(
  requestId: string,
  adminId: string,
  overrides?: {
    requestedPunchIn?: string | Date;
    requestedPunchOut?: string | Date;
    status?: AttendanceStatus;
    adminNotes?: string;
  }
) {
  const existingReq = await findRegularizationById(requestId);
  if (!existingReq) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Regularization request not found.',
        status: 404,
      },
    };
  }

  if (existingReq.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending regularization requests can be modified.',
        status: 400,
      },
    };
  }

  if (await isNonAdminSelfAction(adminId, existingReq.userId)) {
    return {
      success: false as const,
      error: {
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'You cannot approve your own regularization request.',
        status: 403,
      },
    };
  }

  const finalPunchIn =
    overrides?.requestedPunchIn !== undefined
      ? parseTimestamp(overrides.requestedPunchIn)
      : existingReq.requestedPunchIn;
  const finalPunchOut =
    overrides?.requestedPunchOut !== undefined
      ? parseTimestamp(overrides.requestedPunchOut)
      : existingReq.requestedPunchOut;

  if (!finalPunchIn || !finalPunchOut || finalPunchOut.getTime() <= finalPunchIn.getTime()) {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_TIME_RANGE',
        message: 'Proposed punch-out time must be later than punch-in time.',
        status: 400,
      },
    };
  }

  const existingAttendance = await findAttendanceForRegularizationByUserDate(
    existingReq.userId,
    existingReq.workDate
  );

  const trimmedNotes = overrides?.adminNotes?.trim() || undefined;
  const auditReason = trimmedNotes
    ? `Approved regularization request: ${existingReq.reason} (${trimmedNotes})`
    : `Approved regularization request: ${existingReq.reason}`;

  const prepared = await prepareRegularizationTx({
    existing: existingAttendance,
    userId: existingReq.userId,
    workDate: existingReq.workDate,
    firstPunchIn: finalPunchIn,
    lastPunchOut: finalPunchOut,
    status: overrides?.status,
    adminId,
    reason: auditReason,
    source: 'REQUEST_APPROVAL',
  });

  if (!prepared.success) {
    return prepared;
  }

  const result = await approveRegularizationInTransaction({
    requestId,
    adminId,
    adminNotes: trimmedNotes ?? null,
    regularizationTx: prepared.txParams,
  });

  return {
    success: true as const,
    request: result.request,
    record: result.record,
    auditLog: result.auditLog,
  };
}

export async function rejectRegularizationRequest(
  requestId: string,
  adminId: string,
  adminNotes: string
) {
  const existingReq = await findRegularizationById(requestId);
  if (!existingReq) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Regularization request not found.',
        status: 404,
      },
    };
  }

  if (existingReq.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending regularization requests can be modified.',
        status: 400,
      },
    };
  }

  const trimmedNotes = (adminNotes ?? '').trim();
  if (!trimmedNotes) {
    return {
      success: false as const,
      error: {
        code: 'REG_EMPTY_REASON',
        message: 'A valid reason is required when submitting or rejecting a regularization request.',
        status: 400,
      },
    };
  }

  if (await isNonAdminSelfAction(adminId, existingReq.userId)) {
    return {
      success: false as const,
      error: {
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'You cannot reject your own regularization request.',
        status: 403,
      },
    };
  }

  const request = await rejectRegularizationRequestRecord(requestId, adminId, trimmedNotes);
  return {
    success: true as const,
    request,
  };
}
