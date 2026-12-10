-- Decision 20: Backfill attendance status (P / HD / A) for all completed shifts using total shift time (grossMinutes)
UPDATE "hrm_attendance_records"
SET "status" = CASE
  WHEN "grossMinutes" >= 450 THEN 'P'::"AttendanceStatus"
  WHEN "grossMinutes" >= 300 THEN 'HD'::"AttendanceStatus"
  ELSE 'A'::"AttendanceStatus"
END
WHERE "status" IN ('P', 'HD', 'A')
  AND "lastPunchOut" IS NOT NULL
  AND "status" <> CASE
    WHEN "grossMinutes" >= 450 THEN 'P'::"AttendanceStatus"
    WHEN "grossMinutes" >= 300 THEN 'HD'::"AttendanceStatus"
    ELSE 'A'::"AttendanceStatus"
  END;
