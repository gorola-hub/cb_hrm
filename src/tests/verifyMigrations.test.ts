import { describe, it, expect } from 'vitest';
import path from 'path';
import {
  validateHrmMigrationSql,
  verifyAllHrmMigrations,
} from '../../scripts/verify-hrm-migrations.mjs';

describe('HRM Shared-Database Migration Isolation Guard (Phase 7.5)', () => {
  it('passes all existing HRM migration files in prisma/migrations', () => {
    const migrationsDir = path.resolve(process.cwd(), 'prisma/migrations');
    const result = verifyAllHrmMigrations(migrationsDir);
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.checkedFiles.length).toBeGreaterThan(0);
  });

  it('allows valid hrm_* DDL and foreign keys referencing CRM users/roles', () => {
    const validSql = `
      -- Add ANOMALY_STALE
      ALTER TYPE "AttendanceStatus" ADD VALUE IF NOT EXISTS 'ANOMALY_STALE';
      CREATE TABLE "hrm_leave_balances" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        CONSTRAINT "hrm_leave_balances_pkey" PRIMARY KEY ("id")
      );
      ALTER TABLE "hrm_leave_balances" ADD CONSTRAINT "hrm_leave_balances_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
      CREATE UNIQUE INDEX "hrm_leave_balances_userId_key" ON "hrm_leave_balances"("userId");
      ALTER TABLE "hrm_shifts" ALTER COLUMN "code" TYPE TEXT USING "code"::TEXT;
      DROP TYPE "ShiftCode";
    `;
    const result = validateHrmMigrationSql(validSql, 'valid_hrm.sql');
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('allows RegularizationStatus enum and hrm_regularization_requests table DDL', () => {
    const regSql = `
      CREATE TYPE "RegularizationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
      CREATE TABLE "hrm_regularization_requests" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "status" "RegularizationStatus" NOT NULL DEFAULT 'PENDING',
        CONSTRAINT "hrm_regularization_requests_pkey" PRIMARY KEY ("id")
      );
      CREATE INDEX "hrm_regularization_requests_userId_workDate_status_idx"
        ON "hrm_regularization_requests"("userId", "workDate", "status");
      ALTER TABLE "hrm_regularization_requests" ADD CONSTRAINT "hrm_regularization_requests_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    `;
    const result = validateHrmMigrationSql(regSql, 'reg_hrm.sql');
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('allows BreakRegularizationAction enum, hrm_break_regularization_requests table, and hrm_attendance_audit_logs extensions', () => {
    const breakRegSql = `
      CREATE TYPE "BreakRegularizationAction" AS ENUM ('ADD', 'EDIT', 'DELETE');
      ALTER TABLE "hrm_attendance_audit_logs"
        ADD COLUMN "employeeId" TEXT,
        ADD COLUMN "changedByRole" TEXT,
        ADD COLUMN "category" TEXT NOT NULL DEFAULT 'ATTENDANCE',
        ADD COLUMN "source" TEXT NOT NULL DEFAULT 'DIRECT_EDIT',
        ADD COLUMN "fieldChanged" TEXT,
        ADD COLUMN "oldValue" TEXT,
        ADD COLUMN "newValue" TEXT;
      CREATE TABLE "hrm_break_regularization_requests" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "attendanceRecordId" TEXT NOT NULL,
        "breakRecordId" TEXT,
        "action" "BreakRegularizationAction" NOT NULL,
        "status" "RegularizationStatus" NOT NULL DEFAULT 'PENDING',
        CONSTRAINT "hrm_break_regularization_requests_pkey" PRIMARY KEY ("id")
      );
      ALTER TABLE "hrm_break_regularization_requests" ADD CONSTRAINT "hrm_break_regularization_requests_attendanceRecordId_fkey"
        FOREIGN KEY ("attendanceRecordId") REFERENCES "hrm_attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    `;
    const result = validateHrmMigrationSql(breakRegSql, 'break_reg_hrm.sql');
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('allows renaming adminId to actorId on hrm_attendance_audit_logs', () => {
    const renameSql = `
      ALTER TABLE "hrm_attendance_audit_logs" RENAME COLUMN "adminId" TO "actorId";
    `;
    const result = validateHrmMigrationSql(renameSql, 'rename_actor_id.sql');
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('rejects DDL mutating CRM-owned tables or unknown non-hrm_* tables', () => {
    const forbiddenCases = [
      'ALTER TABLE "users" ADD COLUMN "leaveDays" INTEGER;',
      'DROP TABLE "shipments";',
      'CREATE TABLE "invoices" ("id" TEXT NOT NULL);',
      'TRUNCATE TABLE "roles";',
      'ALTER TABLE "public"."customers" DROP COLUMN "name";',
      'CREATE INDEX "users_email_custom_idx" ON "users"("email");',
      'DROP INDEX "users_email_key";',
    ];

    for (const sql of forbiddenCases) {
      const result = validateHrmMigrationSql(sql, 'forbidden.sql');
      expect(result.valid, `Expected violation for: ${sql}`).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
    }
  });

  it('rejects DDL mutating CRM-owned enums or unknown enums', () => {
    const enumCases = [
      'ALTER TYPE "PaymentStatus" ADD VALUE \'DISPUTED\';',
      'DROP TYPE "UserRole";',
      'CREATE TYPE "CustomCrmType" AS ENUM (\'A\');',
    ];

    for (const sql of enumCases) {
      const result = validateHrmMigrationSql(sql, 'forbidden_enum.sql');
      expect(result.valid, `Expected enum violation for: ${sql}`).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
    }
  });

  it('ignores SQL comments and string literals', () => {
    const commentSql = `
      -- Never run ALTER TABLE "users" here
      /* DROP TABLE "shipments" inside comment */
      INSERT INTO "hrm_leave_types" ("id", "code", "name") VALUES ('lt_1', 'CASUAL', 'ALTER TABLE "users"');
    `;
    const result = validateHrmMigrationSql(commentSql, 'comments.sql');
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });
});

