'use client';

import { useEffect } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { AttendanceCalendar } from '@/components/attendance/AttendanceCalendar';

export interface EmployeeCalendarModalProps {
  employee: {
    userId: string;
    alias: string;
    name?: string;
    roleCode?: string;
  } | null;
  onClose: () => void;
}

export function EmployeeCalendarModal({
  employee,
  onClose,
}: EmployeeCalendarModalProps) {
  useEffect(() => {
    if (!employee) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [employee, onClose]);

  if (!employee) return null;

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Monthly calendar for ${employee.alias}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden my-2">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-secondary/40">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-amber-500 dark:text-[#ffd700]" />
            <div>
              <h3 className="text-base font-bold text-foreground font-serif">
                {employee.alias} — Monthly Attendance Calendar
              </h3>
              {(employee.name || employee.roleCode) && (
                <p className="text-xs text-muted-foreground">
                  {[employee.name, employee.roleCode].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close employee calendar"
            className="p-1.5 rounded-lg border border-border bg-background hover:bg-secondary text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div data-lenis-prevent className="p-3 sm:p-4 max-h-[86vh] overflow-y-auto">
          <AttendanceCalendar
            fetchUrl={`/api/admin/attendance/employee/${employee.userId}/monthly`}
            readOnly
            compact
            adminTargetEmployee={employee}
          />
        </div>
      </div>
    </div>
  );
}
