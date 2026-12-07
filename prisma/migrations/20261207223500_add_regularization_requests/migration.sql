-- CreateEnum
CREATE TYPE "RegularizationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "hrm_regularization_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attendanceRecordId" TEXT,
    "workDate" TEXT NOT NULL,
    "requestedPunchIn" TIMESTAMP(3) NOT NULL,
    "requestedPunchOut" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RegularizationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hrm_regularization_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hrm_regularization_requests_userId_workDate_status_idx" ON "hrm_regularization_requests"("userId", "workDate", "status");

-- CreateIndex
CREATE INDEX "hrm_regularization_requests_status_createdAt_idx" ON "hrm_regularization_requests"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "hrm_regularization_requests" ADD CONSTRAINT "hrm_regularization_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_regularization_requests" ADD CONSTRAINT "hrm_regularization_requests_attendanceRecordId_fkey" FOREIGN KEY ("attendanceRecordId") REFERENCES "hrm_attendance_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hrm_regularization_requests" ADD CONSTRAINT "hrm_regularization_requests_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
