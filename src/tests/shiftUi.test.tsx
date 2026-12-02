import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShiftMasterManager } from '@/components/admin/ShiftMasterManager';
import { ShiftAssignmentModal } from '@/components/admin/ShiftAssignmentModal';
import { Navbar } from '@/components/layout/Navbar';

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

describe('Phase 9: Shift Master & Assignment UI Components', () => {
  const sampleShifts = [
    {
      id: 'sh_1900',
      code: 'SHIFT_1900',
      displayName: '19:00 - 03:30 IST',
      startTime: '19:00',
      durationMins: 510,
      graceMinutes: 15,
      isActive: true,
      _count: { employeeShifts: 4 },
    },
  ];

  const sampleEmployees = [
    {
      id: 'usr_1',
      name: 'Denver Broker',
      email: 'broker@capitalbridgelogistics.com',
      empId: 'EMP001',
      role: { code: 'BROKER', name: 'Broker' },
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Navbar Admin Shifts Link', () => {
    const baseUser = {
      id: 'usr_1',
      name: 'Test User',
      email: 'user@capitalbridgelogistics.com',
      designation: { name: 'Lead' },
    };

    it('shows Shifts link (/admin/shifts) for ADMIN and hides it for BROKER', () => {
      const { rerender } = render(
        <Navbar
          user={{ ...baseUser, role: { code: 'BROKER', name: 'Broker' } }}
          initialPendingLeaveCount={0}
        />
      );
      expect(screen.queryByRole('link', { name: /^shifts$/i })).toBeNull();

      rerender(
        <Navbar
          user={{ ...baseUser, role: { code: 'ADMIN', name: 'Admin' } }}
          initialPendingLeaveCount={0}
        />
      );
      expect(screen.getByRole('link', { name: /^shifts$/i })).toHaveAttribute(
        'href',
        '/admin/shifts'
      );
    });
  });

  describe('ShiftMasterManager', () => {
    it('creates a new custom shift via POST /api/admin/shifts and toggles active status', async () => {
      const onRefresh = vi.fn();

      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, shift: { id: 'sh_2000', code: 'SHIFT_2000' } }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, shift: { ...sampleShifts[0], isActive: false } }),
        });

      render(<ShiftMasterManager shifts={sampleShifts} onRefresh={onRefresh} />);

      expect(screen.getByText('19:00 - 03:30 IST')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/shift code/i), { target: { value: 'SHIFT_2000' } });
      fireEvent.change(screen.getByLabelText(/display name/i), {
        target: { value: '20:00 - 04:30 IST' },
      });
      fireEvent.change(screen.getByLabelText(/start time/i), { target: { value: '20:00' } });
      fireEvent.click(screen.getByRole('button', { name: /create shift/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/shifts',
          expect.objectContaining({ method: 'POST' })
        );
        expect(onRefresh).toHaveBeenCalled();
      });

      fireEvent.click(screen.getByRole('button', { name: /deactivate/i }));
      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/shifts/sh_1900',
          expect.objectContaining({ method: 'PATCH' })
        );
      });
    });

    it('defaults new shift duration to 540 mins (9h), edits a shift via modal, and handles safe delete', async () => {
      const onRefresh = vi.fn();

      global.fetch = vi
        .fn()
        // 1. Save edit (PATCH)
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              shift: { ...sampleShifts[0], displayName: '19:00 - 04:00 IST', durationMins: 540 },
            }),
        })
        // 2. Delete fails (409 SHIFT_IN_USE)
        .mockResolvedValueOnce({
          ok: false,
          json: () =>
            Promise.resolve({
              success: false,
              error: {
                code: 'SHIFT_IN_USE',
                message: 'Cannot delete a shift that has existing assignments or attendance records. Deactivate it instead.',
              },
            }),
        })
        // 3. Delete succeeds (200)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true }),
        });

      render(<ShiftMasterManager shifts={sampleShifts} onRefresh={onRefresh} />);

      expect((screen.getByLabelText(/duration \(mins\)/i) as HTMLInputElement).value).toBe('540');

      // Open Edit Modal
      fireEvent.click(screen.getByRole('button', { name: /edit shift shift_1900/i }));
      fireEvent.change(screen.getByLabelText(/edit display name/i), {
        target: { value: '19:00 - 04:00 IST' },
      });
      fireEvent.change(screen.getByLabelText(/edit duration/i), {
        target: { value: '540' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/shifts/sh_1900',
          expect.objectContaining({
            method: 'PATCH',
            body: expect.stringContaining('"durationMins":540'),
          })
        );
        expect(onRefresh).toHaveBeenCalledTimes(1);
      });

      // Delete conflict shows inline error
      fireEvent.click(screen.getByRole('button', { name: /delete shift shift_1900/i }));
      await waitFor(() => {
        expect(screen.getByText(/cannot delete a shift that has existing assignments/i)).toBeInTheDocument();
      });

      // Delete succeeds
      fireEvent.click(screen.getByRole('button', { name: /delete shift shift_1900/i }));
      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/shifts/sh_1900',
          expect.objectContaining({ method: 'DELETE' })
        );
        expect(onRefresh).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('ShiftAssignmentModal', () => {
    it('submits assignment and displays inline conflict error when API returns 409', async () => {
      const onClose = vi.fn();
      const onAssigned = vi.fn();

      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          json: () =>
            Promise.resolve({
              success: false,
              error: {
                code: 'SHIFT_OVERLAPPING_ASSIGNMENT',
                message: 'Employee already has an overlapping shift assignment for the selected date range.',
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true, assignment: { id: 'asg_1' } }),
        });

      render(
        <ShiftAssignmentModal
          isOpen={true}
          employees={sampleEmployees}
          shifts={sampleShifts}
          onClose={onClose}
          onAssigned={onAssigned}
        />
      );

      fireEvent.change(screen.getByLabelText(/effective from/i), {
        target: { value: '2026-12-01' },
      });
      fireEvent.click(screen.getByRole('button', { name: /assign shift/i }));

      await waitFor(() => {
        expect(
          screen.getByText(/overlapping shift assignment for the selected date range/i)
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /assign shift/i }));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/admin/shift-assignments',
          expect.objectContaining({ method: 'POST' })
        );
        expect(onAssigned).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('keeps ACCOUNTANT in the employee dropdown while excluding OWNER', () => {
      render(
        <ShiftAssignmentModal
          isOpen={true}
          employees={[
            ...sampleEmployees,
            {
              id: 'usr_acct',
              name: 'Sam Accountant',
              email: 'acct@capitalbridgelogistics.com',
              empId: 'EMP002',
              role: { code: 'ACCOUNTANT', name: 'Accountant' },
            },
            {
              id: 'usr_owner',
              name: 'Company Owner',
              email: 'owner@capitalbridgelogistics.com',
              empId: 'EMP000',
              role: { code: 'OWNER', name: 'Owner' },
            },
          ]}
          shifts={sampleShifts}
          onClose={vi.fn()}
          onAssigned={vi.fn()}
        />
      );

      const employeeSelect = screen.getByLabelText(/employee/i);
      expect(employeeSelect.textContent).toContain('Denver Broker (BROKER)');
      expect(employeeSelect.textContent).toContain('Sam Accountant (ACCOUNTANT)');
      expect(employeeSelect.textContent).not.toContain('Company Owner');
      expect(employeeSelect.textContent).not.toContain('(OWNER)');
    });
  });
});

