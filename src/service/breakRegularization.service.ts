import { BreakRegularizationAction, RegularizationStatus } from '@prisma/client';
import { getISTDateString, validateBreakIntervals } from '@/lib/dateUtils';
import { findAttendanceForRegularizationById } from '@/repository/adminAttendance.repository';
import {
  approveBreakRegularizationInTransaction,
  cancelBreakRegularizationRequest,
  countPendingBreakRegularizations,
  createBreakRegularizationRequest,
  findAllBreakRegularizations,
  findBreakRegularizationById,
  findBreakRegularizationsByUserId,
  findPendingBreakRegularization,
  rejectBreakRegularizationRequestRecord,
} from '@/repository/breakRegularization.repository';
import { isNonAdminSelfAction } from '@/service/permission.service';

export interface SubmitBreakRegularizationInput {
  attendanceRecordId: string;
  breakRecordId?: string | null;
  action: BreakRegularizationAction;
  requestedBreakStart?: string | Date | null;
  requestedBreakEnd?: string | Date | null;
  reason: string;
}

function parseTimestamp(value: string | Date | undefined | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Submits an employee break regularization request (ADD / EDIT / DELETE), including for IN_PROGRESS shifts.
 */
export async function submitBreakRegularizationRequest(
  userId: string,
  input: SubmitBreakRegularizationInput,
  referenceTime: Date = new Date()
) {
  const trimmedReason = (input.reason ?? '').trim();
  if (!trimmedReason) {
    return {
      success: false as const,
      error: {
        code: 'REG_EMPTY_REASON',
        message: 'A valid reason is required when submitting or rejecting a break regularization request.',
        status: 400,
      },
    };
  }

  const attendance = await findAttendanceForRegularizationById(input.attendanceRecordId);
  if (!attendance) {
    return {
      success: false as const,
      error: {
        code: 'ATT_RECORD_NOT_FOUND',
        message: 'Attendance record not found.',
        status: 404,
      },
    };
  }

  if (attendance.userId !== userId) {
    return {
      success: false as const,
      error: {
        code: 'REG_FORBIDDEN',
        message: 'You are not authorized to request break changes for this attendance record.',
        status: 403,
      },
    };
  }

  if (attendance.status === 'LV' || attendance.status === 'WO') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Break regularization is not permitted on leave or week-off days.',
        status: 400,
      },
    };
  }

  const todayIST = getISTDateString(referenceTime);
  if (attendance.workDate > todayIST) {
    return {
      success: false as const,
      error: {
        code: 'REG_FUTURE_DATE_FORBIDDEN',
        message: 'Cannot submit a break regularization request for a future date.',
        status: 400,
      },
    };
  }

  if (input.action === 'EDIT' || input.action === 'DELETE') {
    if (!input.breakRecordId) {
      return {
        success: false as const,
        error: {
          code: 'BRK_NOT_FOUND',
          message: 'Target break record ID is required for EDIT or DELETE.',
          status: 400,
        },
      };
    }
    const targetBreak = attendance.breaks.find((b) => b.id === input.breakRecordId);
    if (!targetBreak) {
      return {
        success: false as const,
        error: {
          code: 'BRK_NOT_FOUND',
          message: 'Target break record was not found on this shift.',
          status: 404,
        },
      };
    }
  }

  let reqStart: Date | null = null;
  let reqEnd: Date | null = null;

  if (input.action === 'ADD' || input.action === 'EDIT') {
    reqStart = parseTimestamp(input.requestedBreakStart);
    reqEnd = parseTimestamp(input.requestedBreakEnd);

    const siblingBreaks = attendance.breaks
      .filter((b) => (input.action === 'EDIT' ? b.id !== input.breakRecordId : true))
      .filter((b) => b.breakEnd !== null)
      .map((b) => ({
        id: b.id,
        breakStart: b.breakStart,
        breakEnd: b.breakEnd,
      }));

    const windowEnd = attendance.lastPunchOut ?? referenceTime;
    const validated = validateBreakIntervals({
      breaks: [
        ...siblingBreaks,
        {
          id: input.breakRecordId ?? undefined,
          breakStart: reqStart,
          breakEnd: reqEnd,
        },
      ],
      windowStart: attendance.firstPunchIn,
      windowEnd,
    });

    if (!validated.success) {
      return validated;
    }
  }

  const duplicate = await findPendingBreakRegularization({
    userId,
    attendanceRecordId: attendance.id,
    breakRecordId: input.breakRecordId ?? null,
  });
  if (
    duplicate &&
    (input.breakRecordId
      ? duplicate.breakRecordId === input.breakRecordId
      : duplicate.action === input.action &&
        duplicate.requestedBreakStart?.getTime() === reqStart?.getTime() &&
        duplicate.requestedBreakEnd?.getTime() === reqEnd?.getTime())
  ) {
    return {
      success: false as const,
      error: {
        code: 'REG_DUPLICATE_PENDING',
        message: 'A pending break regularization request already exists for this selection.',
        status: 409,
      },
    };
  }

  const request = await createBreakRegularizationRequest({
    userId,
    attendanceRecordId: attendance.id,
    breakRecordId: input.breakRecordId ?? null,
    workDate: attendance.workDate,
    action: input.action,
    requestedBreakStart: reqStart,
    requestedBreakEnd: reqEnd,
    reason: trimmedReason,
  });

  return {
    success: true as const,
    request,
  };
}

export async function getMyBreakRegularizations(userId: string) {
  return findBreakRegularizationsByUserId(userId);
}

export async function cancelMyBreakRegularization(userId: string, requestId: string) {
  const existing = await findBreakRegularizationById(requestId);
  if (!existing) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Break regularization request not found.',
        status: 404,
      },
    };
  }

  if (existing.userId !== userId) {
    return {
      success: false as const,
      error: {
        code: 'REG_FORBIDDEN',
        message: 'You are not authorized to modify this break regularization request.',
        status: 403,
      },
    };
  }

  if (existing.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending break regularization requests can be modified.',
        status: 400,
      },
    };
  }

  const request = await cancelBreakRegularizationRequest(requestId);
  return {
    success: true as const,
    request,
  };
}

export async function listAdminBreakRegularizations(status?: RegularizationStatus) {
  const [requests, pendingCount] = await Promise.all([
    findAllBreakRegularizations(status ? { status } : undefined),
    countPendingBreakRegularizations(),
  ]);
  return { requests, pendingCount };
}

export async function approveBreakRegularizationRequest(
  requestId: string,
  adminId: string,
  overrides?: {
    requestedBreakStart?: string | Date;
    requestedBreakEnd?: string | Date;
    adminNotes?: string;
  }
) {
  const existingReq = await findBreakRegularizationById(requestId);
  if (!existingReq) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Break regularization request not found.',
        status: 404,
      },
    };
  }

  if (await isNonAdminSelfAction(adminId, existingReq.userId)) {
    return {
      success: false as const,
      error: {
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'You cannot approve your own break regularization request.',
        status: 403,
      },
    };
  }

  if (existingReq.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending break regularization requests can be modified.',
        status: 400,
      },
    };
  }

  const att = existingReq.attendanceRecord;
  let finalStart: Date | null = null;
  let finalEnd: Date | null = null;
  let durationMinutes = 0;

  if (existingReq.action === 'ADD' || existingReq.action === 'EDIT') {
    finalStart =
      overrides?.requestedBreakStart !== undefined
        ? parseTimestamp(overrides.requestedBreakStart)
        : existingReq.requestedBreakStart;
    finalEnd =
      overrides?.requestedBreakEnd !== undefined
        ? parseTimestamp(overrides.requestedBreakEnd)
        : existingReq.requestedBreakEnd;

    const siblingBreaks = att.breaks
      .filter((b) => (existingReq.action === 'EDIT' ? b.id !== existingReq.breakRecordId : true))
      .filter((b) => b.breakEnd !== null)
      .map((b) => ({
        id: b.id,
        breakStart: b.breakStart,
        breakEnd: b.breakEnd,
      }));

    const validated = validateBreakIntervals({
      breaks: [
        ...siblingBreaks,
        {
          id: existingReq.breakRecordId ?? undefined,
          breakStart: finalStart,
          breakEnd: finalEnd,
        },
      ],
      windowStart: att.firstPunchIn,
      windowEnd: att.lastPunchOut ?? new Date(),
    });

    if (!validated.success) {
      return validated;
    }

    durationMinutes = Math.max(
      0,
      Math.round((finalEnd!.getTime() - finalStart!.getTime()) / 60000)
    );
  }

  const trimmedNotes = overrides?.adminNotes?.trim() || undefined;
  const auditReason = trimmedNotes
    ? `Approved break regularization (${existingReq.action}): ${existingReq.reason} (${trimmedNotes})`
    : `Approved break regularization (${existingReq.action}): ${existingReq.reason}`;

  const result = await approveBreakRegularizationInTransaction({
    requestId,
    attendanceRecordId: existingReq.attendanceRecordId,
    employeeId: existingReq.userId,
    adminId,
    adminNotes: trimmedNotes ?? null,
    action: existingReq.action,
    breakRecordId: existingReq.breakRecordId,
    breakStart: finalStart,
    breakEnd: finalEnd,
    durationMinutes,
    reason: auditReason,
  });

  return {
    success: true as const,
    request: result.request,
    record: result.record,
    auditLog: result.auditLog,
    auditLogs: result.auditLogs,
  };
}

export async function rejectBreakRegularizationRequest(
  requestId: string,
  adminId: string,
  adminNotes: string
) {
  const existingReq = await findBreakRegularizationById(requestId);
  if (!existingReq) {
    return {
      success: false as const,
      error: {
        code: 'REG_NOT_FOUND',
        message: 'Break regularization request not found.',
        status: 404,
      },
    };
  }

  if (await isNonAdminSelfAction(adminId, existingReq.userId)) {
    return {
      success: false as const,
      error: {
        code: 'SELF_ACTION_FORBIDDEN',
        message: 'You cannot reject your own break regularization request.',
        status: 403,
      },
    };
  }

  if (existingReq.status !== 'PENDING') {
    return {
      success: false as const,
      error: {
        code: 'REG_INVALID_STATE',
        message: 'Only pending break regularization requests can be modified.',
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
        message: 'A valid reason is required when submitting or rejecting a break regularization request.',
        status: 400,
      },
    };
  }

  const request = await rejectBreakRegularizationRequestRecord(requestId, adminId, trimmedNotes);
  return {
    success: true as const,
    request,
  };
}
