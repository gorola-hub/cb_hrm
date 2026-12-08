import { prisma } from '@/lib/prisma';
import {
  AuditFieldDiffEntry,
  writeFieldAuditLogsTx,
} from '@/repository/adminAttendance.repository';

export async function findBalancesForUserYear(userId: string, year: number) {
  return prisma.leaveBalance.findMany({
    where: { userId, year },
    include: { leaveType: true },
    orderBy: { leaveType: { code: 'asc' } },
  });
}

export async function findBalance(userId: string, leaveTypeId: string, year: number) {
  return prisma.leaveBalance.findUnique({
    where: {
      userId_leaveTypeId_year: {
        userId,
        leaveTypeId,
        year,
      },
    },
    include: { leaveType: true },
  });
}

export async function upsertLeaveBalance(
  data: {
    userId: string;
    leaveTypeId: string;
    year: number;
    entitledDays: number;
    carriedForwardDays?: number;
    adjustedDays?: number;
    notes?: string | null;
  },
  audit?: {
    actorId: string;
    leaveTypeCode: string;
    prevEntitled: number;
    prevAdjusted: number;
    reason: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const balance = await tx.leaveBalance.upsert({
      where: {
        userId_leaveTypeId_year: {
          userId: data.userId,
          leaveTypeId: data.leaveTypeId,
          year: data.year,
        },
      },
      update: {
        entitledDays: data.entitledDays,
        ...(data.carriedForwardDays !== undefined
          ? { carriedForwardDays: data.carriedForwardDays }
          : {}),
        ...(data.adjustedDays !== undefined ? { adjustedDays: data.adjustedDays } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
      create: {
        userId: data.userId,
        leaveTypeId: data.leaveTypeId,
        year: data.year,
        entitledDays: data.entitledDays,
        carriedForwardDays: data.carriedForwardDays ?? 0,
        adjustedDays: data.adjustedDays ?? 0,
        notes: data.notes ?? null,
      },
      include: { leaveType: true },
    });

    if (audit) {
      const diffs: AuditFieldDiffEntry[] = [];
      const nextAdjusted = data.adjustedDays ?? 0;

      if (data.entitledDays !== audit.prevEntitled) {
        diffs.push({
          category: 'LEAVE_BALANCE',
          fieldChanged: `${audit.leaveTypeCode} Entitled Days (FY ${data.year})`,
          oldValue: `${audit.prevEntitled}d`,
          newValue: `${data.entitledDays}d`,
        });
      }

      if (nextAdjusted !== audit.prevAdjusted) {
        diffs.push({
          category: 'LEAVE_BALANCE',
          fieldChanged: `${audit.leaveTypeCode} Adjusted Days (FY ${data.year})`,
          oldValue: `${audit.prevAdjusted}d`,
          newValue: `${nextAdjusted}d`,
        });
      }

      if (diffs.length > 0) {
        const actor = await tx.user.findUnique({
          where: { id: audit.actorId },
          select: { role: { select: { code: true } } },
        });
        await writeFieldAuditLogsTx(tx, {
          attendanceRecordId: null,
          workDate: null,
          employeeId: data.userId,
          actorId: audit.actorId,
          changedByRole: actor?.role?.code ?? 'ADMIN',
          source: 'DIRECT_EDIT',
          reason: audit.reason,
          previousValues: {
            entitledDays: audit.prevEntitled,
            adjustedDays: audit.prevAdjusted,
          },
          newValues: {
            entitledDays: data.entitledDays,
            adjustedDays: nextAdjusted,
            notes: data.notes ?? null,
          },
          diffs,
        });
      }
    }

    return balance;
  });
}

export async function upsertCarriedForward(
  data: {
    userId: string;
    leaveTypeId: string;
    year: number;
    defaultEntitledDays: number;
    carriedForwardDays: number;
  },
  audit?: {
    actorId: string;
    fromYear: number;
    leaveTypeCode: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const existingTarget = await tx.leaveBalance.findUnique({
      where: {
        userId_leaveTypeId_year: {
          userId: data.userId,
          leaveTypeId: data.leaveTypeId,
          year: data.year,
        },
      },
    });
    const prevCarried = existingTarget?.carriedForwardDays ?? 0;

    const balance = await tx.leaveBalance.upsert({
      where: {
        userId_leaveTypeId_year: {
          userId: data.userId,
          leaveTypeId: data.leaveTypeId,
          year: data.year,
        },
      },
      update: {
        carriedForwardDays: data.carriedForwardDays,
      },
      create: {
        userId: data.userId,
        leaveTypeId: data.leaveTypeId,
        year: data.year,
        entitledDays: data.defaultEntitledDays,
        carriedForwardDays: data.carriedForwardDays,
        adjustedDays: 0,
      },
      include: { leaveType: true },
    });

    if (audit && prevCarried !== data.carriedForwardDays) {
      const actor = await tx.user.findUnique({
        where: { id: audit.actorId },
        select: { role: { select: { code: true } } },
      });
      await writeFieldAuditLogsTx(tx, {
        attendanceRecordId: null,
        workDate: null,
        employeeId: data.userId,
        actorId: audit.actorId,
        changedByRole: actor?.role?.code ?? 'ADMIN',
        source: 'CARRY_FORWARD',
        reason: `FY ${audit.fromYear} -> FY ${data.year} Carry-Forward Rollover`,
        previousValues: { carriedForwardDays: prevCarried },
        newValues: { carriedForwardDays: data.carriedForwardDays },
        diffs: [
          {
            category: 'LEAVE_BALANCE',
            fieldChanged: `${audit.leaveTypeCode} Carried Forward Days (FY ${data.year})`,
            oldValue: `${prevCarried}d`,
            newValue: `${data.carriedForwardDays}d`,
          },
        ],
      });
    }

    return balance;
  });
}

export async function findUserJoiningDate(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      dateOfJoining: true,
    },
  });
}

export async function findActiveUsersForBalances(userId?: string) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      ...(userId ? { id: userId } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      empId: true,
      alias: true,
      dateOfJoining: true,
      role: {
        select: {
          code: true,
          name: true,
        },
      },
    },
    orderBy: [{ empId: 'asc' }, { name: 'asc' }],
  });
}

