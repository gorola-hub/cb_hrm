import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AttendanceCalendar } from '@/components/attendance/AttendanceCalendar';
import { DayDetailModal } from '@/components/attendance/DayDetailModal';
import { ShiftTimelineBar } from '@/components/attendance/ShiftTimelineBar';
import { MonthDayAttendance } from '@/service/attendance.service';

describe('Phase 11 Step 11.5: Calendar Cell Punch Times, ShiftTimelineBar & DayDetailModal Regularization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('TS-ADM-TL-JITTER-001: ShiftTimelineBar renders work/break segments with fixed portal hover tooltip immune to layout shift and 1s ticks', () => {
    const startIso = '2026-12-07T19:00:00+05:30';
    const { container, rerender } = render(
      <ShiftTimelineBar
        firstPunchIn={startIso}
        lastPunchOut={null}
        status="IN_PROGRESS"
        nowMs={new Date('2026-12-07T22:00:00+05:30').getTime()}
        breaks={[
          {
            id: 'b1',
            breakStart: '2026-12-07T21:00:00+05:30',
            breakEnd: '2026-12-07T21:30:00+05:30',
            durationMinutes: 30,
          },
        ]}
      />
    );

    const barWrapper = screen.getByTestId('shift-timeline-bar');
    // Must not use space-y-* that causes child reflow, nor native title that conflicts with portal tooltip
    expect(barWrapper.className).not.toContain('space-y-');

    const workSegs = container.querySelectorAll('[data-segment-type="work"]');
    const breakSegs = container.querySelectorAll('[data-segment-type="break"]');
    expect(workSegs.length).toBe(2);
    expect(breakSegs.length).toBe(1);
    expect(screen.getByText('19:00')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(breakSegs[0].getAttribute('title')).toBeNull();
    expect(breakSegs[0].getAttribute('aria-label') || '').toMatch(/30m/);

    // Hover tooltip must render via document.body portal with position:fixed + pointer-events-none
    fireEvent.mouseEnter(breakSegs[0]);
    const tooltip = screen.getByRole('tooltip');
    expect(barWrapper.contains(tooltip)).toBe(false);
    expect(document.body.contains(tooltip)).toBe(true);
    expect(tooltip.className).toContain('fixed');
    expect(tooltip.className).toContain('pointer-events-none');

    // Re-rendering with advancing nowMs tick keeps tooltip mounted cleanly without flicker
    rerender(
      <ShiftTimelineBar
        firstPunchIn={startIso}
        lastPunchOut={null}
        status="IN_PROGRESS"
        nowMs={new Date('2026-12-07T22:00:05+05:30').getTime()}
        breaks={[
          {
            id: 'b1',
            breakStart: '2026-12-07T21:00:00+05:30',
            breakEnd: '2026-12-07T21:30:00+05:30',
            durationMinutes: 30,
          },
        ]}
      />
    );
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('TS-ATT-CAL-001: AttendanceCalendar renders punch-in (bottom-left) and punch-out (bottom-right), --:-- for STALE punch-out / A / LV (never 00:00), and clean WO', async () => {
    const monthlyPayload = {
      success: true,
      data: {
        yearMonth: '2026-12',
        summary: {
          totalDays: 5,
          presentCount: 1,
          halfDayCount: 0,
          absentCount: 1,
          leaveCount: 1,
          weekOffCount: 1,
          lateCount: 0,
          totalNetMinutes: 500,
          totalGrossMinutes: 540,
        },
        days: [
          {
            date: '2026-12-01',
            dayNumber: 1,
            dayOfWeek: 'Tuesday',
            isWeekend: false,
            status: 'ANOMALY_STALE',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            firstPunchIn: '2026-12-01T18:55:00+05:30',
            lastPunchOut: null,
            isRegularized: false,
            breaks: [],
          },
          {
            date: '2026-12-02',
            dayNumber: 2,
            dayOfWeek: 'Wednesday',
            isWeekend: false,
            status: 'A',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            firstPunchIn: null,
            lastPunchOut: null,
            isRegularized: false,
            breaks: [],
          },
          {
            date: '2026-12-03',
            dayNumber: 3,
            dayOfWeek: 'Thursday',
            isWeekend: false,
            status: 'P',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 525,
            totalBreakMinutes: 25,
            netWorkMinutes: 500,
            firstPunchIn: '2026-12-03T18:50:00+05:30',
            lastPunchOut: '2026-12-04T03:35:00+05:30',
            isRegularized: false,
            breaks: [],
          },
          {
            date: '2026-12-04',
            dayNumber: 4,
            dayOfWeek: 'Friday',
            isWeekend: false,
            status: 'LV',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            // Simulate DB synthetic midnight punchIn on Leave records — must NOT render 00:00
            firstPunchIn: '2026-12-04T00:00:00+05:30',
            lastPunchOut: null,
            isRegularized: false,
            breaks: [],
          },
          {
            date: '2026-12-05',
            dayNumber: 5,
            dayOfWeek: 'Saturday',
            isWeekend: true,
            status: 'WO',
            isLate: false,
            lateMinutes: 0,
            grossMinutes: 0,
            totalBreakMinutes: 0,
            netWorkMinutes: 0,
            firstPunchIn: null,
            lastPunchOut: null,
            isRegularized: false,
            breaks: [],
          },
        ],
      },
    };

    global.fetch = vi.fn((url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('/api/regularizations')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true, requests: [] }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(monthlyPayload),
      } as Response);
    });

    render(<AttendanceCalendar />);

    await waitFor(() => {
      const staleCell = screen.getByTestId('day-times-2026-12-01');
      expect(staleCell).toHaveTextContent('18:55');
      expect(staleCell).toHaveTextContent('--:--');

      const absentCell = screen.getByTestId('day-times-2026-12-02');
      expect(absentCell.querySelectorAll('span')[0]).toHaveTextContent('--:--');
      expect(absentCell.querySelectorAll('span')[1]).toHaveTextContent('--:--');

      const presentCell = screen.getByTestId('day-times-2026-12-03');
      expect(presentCell.querySelectorAll('span')[0]).toHaveTextContent('18:50');
      expect(presentCell.querySelectorAll('span')[1]).toHaveTextContent('03:35');

      const leaveCell = screen.getByTestId('day-times-2026-12-04');
      expect(leaveCell.querySelectorAll('span')[0]).toHaveTextContent('--:--');
      expect(leaveCell.querySelectorAll('span')[1]).toHaveTextContent('--:--');
      expect(screen.queryByText('00:00')).toBeNull();

      // Summary and day hours use total shift time (totalGrossMinutes = 540 -> 9.0h; Day 3 = 525 -> 8.8h)
      expect(screen.getByText('Total Work Hours')).toBeInTheDocument();
      expect(screen.getByText('9.0h')).toBeInTheDocument();
      expect(screen.getByText('8.8h')).toBeInTheDocument();
    });

    // Week Off has no time footer
    expect(screen.queryByTestId('day-times-2026-12-05')).toBeNull();

    // Clicking STALE day opens DayDetailModal
    fireEvent.click(screen.getByTestId('day-times-2026-12-01'));
    await waitFor(() => {
      expect(screen.getByText('Attendance Details')).toBeInTheDocument();
    });
  });

  it('DayDetailModal embeds ShiftTimelineBar and submits employee regularization requests (hidden in readOnly mode)', async () => {
    const staleDay = {
      date: '2026-12-01',
      dayNumber: 1,
      dayOfWeek: 'Tuesday',
      isWeekend: false,
      status: 'ANOMALY_STALE',
      isLate: false,
      lateMinutes: 0,
      grossMinutes: 0,
      totalBreakMinutes: 0,
      netWorkMinutes: 0,
      firstPunchIn: new Date('2026-12-01T19:00:00+05:30'),
      lastPunchOut: null,
      isRegularized: false,
      breaks: [],
    } as MonthDayAttendance;

    const onSubmitted = vi.fn();
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true, request: { id: 'reg_1', status: 'PENDING' } }),
    });

    const { rerender } = render(
      <DayDetailModal
        day={staleDay}
        onClose={vi.fn()}
        onRegularizationSubmitted={onSubmitted}
      />
    );

    expect(screen.getByTestId('shift-timeline-bar')).toBeInTheDocument();
    const reqBtn = screen.getByRole('button', { name: /request regularization/i });
    fireEvent.click(reqBtn);

    fireEvent.change(screen.getByLabelText(/proposed punch-out/i), {
      target: { value: '2026-12-02T04:00' },
    });
    fireEvent.change(screen.getByLabelText(/reason/i), {
      target: { value: 'Forgot to punch out due to power cut' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit request/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/regularizations',
        expect.objectContaining({ method: 'POST' })
      );
      expect(onSubmitted).toHaveBeenCalled();
    });

    // readOnly mode (Admin viewing employee calendar) hides Request Regularization
    rerender(<DayDetailModal day={staleDay} onClose={vi.fn()} readOnly />);
    expect(screen.queryByRole('button', { name: /request regularization/i })).toBeNull();
    expect(screen.getByTestId('shift-timeline-bar')).toBeInTheDocument();

    // Closed day with 45m break shows total shift time (9h 0m 0s) in Work Time card (not 8h 15m 0s net)
    const closedDayWithBreaks = {
      date: '2026-12-03',
      dayNumber: 3,
      dayOfWeek: 'Thursday',
      isWeekend: false,
      status: 'P',
      isLate: false,
      lateMinutes: 0,
      grossMinutes: 540,
      totalBreakMinutes: 45,
      netWorkMinutes: 495,
      firstPunchIn: new Date('2026-12-03T18:30:00+05:30'),
      lastPunchOut: new Date('2026-12-04T03:30:00+05:30'),
      isRegularized: false,
      breaks: [
        {
          id: 'brk_day_1',
          attendanceRecordId: 'att_day_3',
          breakStart: new Date('2026-12-03T21:00:00+05:30'),
          breakEnd: new Date('2026-12-03T21:45:00+05:30'),
          durationMinutes: 45,
          createdAt: new Date('2026-12-03T21:00:00+05:30'),
          updatedAt: new Date('2026-12-03T21:45:00+05:30'),
        },
      ],
    } as MonthDayAttendance;
    rerender(<DayDetailModal day={closedDayWithBreaks} onClose={vi.fn()} readOnly />);
    expect(screen.getByText('Work Time')).toBeInTheDocument();
    expect(screen.queryByText('Net Working')).toBeNull();
    expect(screen.getAllByText('9h 0m 0s').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('8h 15m 0s')).toBeNull();
  });
});
