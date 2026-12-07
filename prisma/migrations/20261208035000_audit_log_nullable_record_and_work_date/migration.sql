-- DropForeignKey
ALTER TABLE "hrm_attendance_audit_logs" DROP CONSTRAINT "hrm_attendance_audit_logs_attendanceRecordId_fkey";

-- AlterTable
ALTER TABLE "hrm_attendance_audit_logs"
  ALTER COLUMN "attendanceRecordId" DROP NOT NULL,
  ADD COLUMN "workDate" TEXT;

-- CreateIndex
CREATE INDEX "hrm_attendance_audit_logs_workDate_createdAt_idx" ON "hrm_attendance_audit_logs"("workDate", "createdAt");

-- AddForeignKey
ALTER TABLE "hrm_attendance_audit_logs" ADD CONSTRAINT "hrm_attendance_audit_logs_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "hrm_attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;
