-- CreateEnum
CREATE TYPE "BreakRegularizationAction" AS ENUM ('ADD', 'EDIT', 'DELETE');

-- AlterTable
ALTER TABLE "hrm_attendance_audit_logs"
  ADD COLUMN "employeeId" TEXT,
  ADD COLUMN "changedByRole" TEXT,
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'ATTENDANCE',
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'DIRECT_EDIT',
  ADD COLUMN "fieldChanged" TEXT,
  ADD COLUMN "oldValue" TEXT,
  ADD COLUMN "newValue" TEXT;

-- CreateTable
CREATE TABLE "hrm_break_regularization_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attendanceRecordId" TEXT NOT NULL,
    "breakRecordId" TEXT,
    "workDate" TEXT NOT NULL,
    "action" "BreakRegularizationAction" NOT NULL,
    "requestedBreakStart" TIMESTAMP(3),
    "requestedBreakEnd" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "status" "RegularizationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hrm_break_regularization_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hrm_attendance_audit_logs_employeeId_createdAt_idx" ON "hrm_attendance_audit_logs"("employeeId", "createdAt");

-- CreateIndex
CREATE INDEX "hrm_attendance_audit_logs_category_createdAt_idx" ON "hrm_attendance_audit_logs"("category", "createdAt");

-- CreateIndex
CREATE INDEX "hrm_break_regularization_requests_userId_workDate_status_idx" ON "hrm_break_regularization_requests"("userId", "workDate", "status");

-- CreateIndex
CREATE INDEX "hrm_break_regularization_requests_status_createdAt_idx" ON "hrm_break_regularization_requests"("status", "createdAt");

-- CreateIndex
CREATE INDEX "hrm_break_regularization_requests_attendanceRecordId_idx" ON "hrm_break_regularization_requests"("attendanceRecordId");

-- AddForeignKey
ALTER TABLE "hrm_attendance_audit_logs" ADD CONSTRAINT "hrm_attendance_audit_logs_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_break_regularization_requests" ADD CONSTRAINT "hrm_break_regularization_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_break_regularization_requests" ADD CONSTRAINT "hrm_break_regularization_requests_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "hrm_attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_break_regularization_requests" ADD CONSTRAINT "hrm_break_regularization_requests_breakRecordId_fkey" FOREIGN KEY ("breakRecordId") REFERENCES "hrm_break_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_break_regularization_requests" ADD CONSTRAINT "hrm_break_regularization_requests_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
