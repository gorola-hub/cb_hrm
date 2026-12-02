import { prisma } from '@/lib/prisma';
import {
  DEFAULT_SHIFT_CODE,
  DEFAULT_SHIFT_EFFECTIVE_FROM,
  DEFAULT_SHIFT_ELIGIBLE_ROLES,
  EXCLUDED_SHIFT_ASSIGNMENT_ROLES,
} from '@/lib/constants';

const assignmentInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      empId: true,
      alias: true,
      role: {
        select: { code: true, name: true },
      },
      designation: {
        select: { name: true },
      },
    },
  },
  shift: true,
};

export async function findAllShiftsWithCounts() {
  const now = new Date();
  const shifts = await prisma.shift.findMany({
    orderBy: [{ isActive: 'desc' }, { startTime: 'asc' }],
    include: {
      _count: {
        select: {
          employeeShifts: {
            where: {
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
              user: {
                role: {
                  code: { notIn: [...EXCLUDED_SHIFT_ASSIGNMENT_ROLES] },
                },
              },
            },
          },
        },
      },
    },
  });
  return shifts;
}

export async function findShiftById(id: string) {
  return prisma.shift.findUnique({ where: { id } });
}

export async function findShiftWithUsageById(id: string) {
  return prisma.shift.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          employeeShifts: true,
          attendanceRecords: true,
        },
      },
    },
  });
}

export async function deleteShiftRecord(id: string) {
  return prisma.shift.delete({ where: { id } });
}

export async function findShiftByCode(code: string) {
  return prisma.shift.findUnique({ where: { code: code.trim().toUpperCase() } });
}

export async function createShiftRecord(data: {
  code: string;
  displayName: string;
  startTime: string;
  durationMins: number;
  graceMinutes: number;
  isActive: boolean;
}) {
  return prisma.shift.create({ data });
}

export async function updateShiftRecord(
  id: string,
  data: {
    displayName?: string;
    startTime?: string;
    durationMins?: number;
    graceMinutes?: number;
    isActive?: boolean;
  }
) {
  return prisma.shift.update({
    where: { id },
    data,
  });
}

export async function findEmployeeShiftAssignments(filters?: {
  userId?: string;
  shiftId?: string;
}) {
  return prisma.employeeShift.findMany({
    where: {
      ...(filters?.userId ? { userId: filters.userId } : {}),
      ...(filters?.shiftId ? { shiftId: filters.shiftId } : {}),
      user: {
        role: {
          code: { notIn: [...EXCLUDED_SHIFT_ASSIGNMENT_ROLES] },
        },
      },
    },
    include: assignmentInclude,
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function findActiveEmployeesForShifts() {
  return prisma.user.findMany({
    where: {
      isActive: true,
      role: {
        code: { notIn: [...EXCLUDED_SHIFT_ASSIGNMENT_ROLES] },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      empId: true,
      alias: true,
      role: { select: { code: true, name: true } },
    },
    orderBy: [{ empId: 'asc' }, { name: 'asc' }],
  });
}

export async function findEmployeeShiftById(id: string) {
  return prisma.employeeShift.findUnique({
    where: { id },
    include: assignmentInclude,
  });
}

export async function findShiftUserById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
      role: { select: { code: true } },
    },
  });
}

export async function findOverlappingEmployeeShifts(
  userId: string,
  effectiveFrom: Date,
  effectiveTo: Date | null,
  excludeId?: string
) {
  return prisma.employeeShift.findMany({
    where: {
      userId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      ...(effectiveTo ? { effectiveFrom: { lte: effectiveTo } } : {}),
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: effectiveFrom } }],
    },
    include: { shift: true },
  });
}

export async function assignShiftInTransaction(data: {
  userId: string;
  shiftId: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  autoClosePrevious: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    if (data.autoClosePrevious) {
      const closeBoundary = new Date(data.effectiveFrom.getTime() - 1000);
      await tx.employeeShift.updateMany({
        where: {
          userId: data.userId,
          effectiveTo: null,
          effectiveFrom: { lt: data.effectiveFrom },
        },
        data: {
          effectiveTo: closeBoundary,
        },
      });
    }

    return tx.employeeShift.create({
      data: {
        userId: data.userId,
        shiftId: data.shiftId,
        effectiveFrom: data.effectiveFrom,
        effectiveTo: data.effectiveTo,
      },
      include: assignmentInclude,
    });
  });
}

export async function updateEmployeeShiftRecord(
  id: string,
  data: {
    shiftId?: string;
    effectiveFrom?: Date;
    effectiveTo?: Date | null;
  }
) {
  return prisma.employeeShift.update({
    where: { id },
    data,
    include: assignmentInclude,
  });
}

export async function deleteEmployeeShiftRecord(id: string) {
  return prisma.employeeShift.delete({
    where: { id },
  });
}

/**
 * Ensures every active eligible employee (BROKER, ADMIN) with zero rows in
 * hrm_employee_shifts receives a persisted default SHIFT_1830 assignment, while
 * cleaning up excluded OWNER rows and legacy auto-seeded baseline defaults on
 * non-eligible roles (e.g. ACCOUNTANT). Serialized via transaction advisory lock.
 */
export async function ensureDefaultShiftAssignments(userIds?: string[]): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7831042)`;

    const userScope = userIds && userIds.length > 0 ? { userId: { in: userIds } } : {};

    await tx.employeeShift.deleteMany({
      where: {
        ...userScope,
        user: {
          role: { code: { in: [...EXCLUDED_SHIFT_ASSIGNMENT_ROLES] } },
        },
      },
    });

    const defaultShift = await tx.shift.findFirst({
      where: { code: DEFAULT_SHIFT_CODE, isActive: true },
      select: { id: true },
    });
    if (!defaultShift) {
      return 0;
    }

    await tx.employeeShift.deleteMany({
      where: {
        ...userScope,
        shiftId: defaultShift.id,
        effectiveFrom: DEFAULT_SHIFT_EFFECTIVE_FROM,
        effectiveTo: null,
        user: {
          role: { code: { notIn: [...DEFAULT_SHIFT_ELIGIBLE_ROLES] } },
        },
      },
    });

    const unassignedUsers = await tx.user.findMany({
      where: {
        isActive: true,
        role: { code: { in: [...DEFAULT_SHIFT_ELIGIBLE_ROLES] } },
        ...(userIds && userIds.length > 0 ? { id: { in: userIds } } : {}),
        employeeShifts: { none: {} },
      },
      select: { id: true },
    });

    if (unassignedUsers.length === 0) {
      return 0;
    }

    const created = await tx.employeeShift.createMany({
      data: unassignedUsers.map((user) => ({
        userId: user.id,
        shiftId: defaultShift.id,
        effectiveFrom: DEFAULT_SHIFT_EFFECTIVE_FROM,
        effectiveTo: null,
      })),
    });

    return created.count;
  });
}

