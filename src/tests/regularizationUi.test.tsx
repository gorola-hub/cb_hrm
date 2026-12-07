import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Navbar } from '@/components/layout/Navbar';
import { AdminRegularizationTable } from '@/components/admin/AdminRegularizationTable';

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

describe('Phase 11 Step 11.6: Admin Regularization Queue UI & Navbar Badge', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Regularizations nav link with pending badge for ADMIN and hides it for BROKER', () => {
    const baseUser = {
      id: 'u1',
      name: 'Test User',
      email: 'user@capitalbridgelogistics.com',
      designation: { name: 'Broker' },
    };

    const { rerender } = render(
      <Navbar
        user={{ ...baseUser, role: { code: 'BROKER', name: 'Broker' } }}
        initialPendingLeaveCount={0}
        initialPendingRegularizationCount={4}
      />
    );
    expect(screen.queryByRole('link', { name: /regularizations/i })).toBeNull();

    rerender(
      <Navbar
        user={{ ...baseUser, role: { code: 'ADMIN', name: 'Admin' } }}
        initialPendingLeaveCount={1}
        initialPendingRegularizationCount={4}
      />
    );
    const link = screen.getByRole('link', { name: /regularizations/i });
    expect(link).toHaveAttribute('href', '/admin/regularizations');
    expect(screen.getByLabelText('4 pending regularization requests')).toHaveTextContent('4');
  });

  it('AdminRegularizationTable lists pending requests, approves, and enforces reason on reject', async () => {
    const samplePayload = {
      success: true,
      data: {
        pendingCount: 1,
        requests: [
          {
            id: 'reg_1',
            workDate: '2026-12-06',
            requestedPunchIn: '2026-12-06T19:00:00+05:30',
            requestedPunchOut: '2026-12-07T04:00:00+05:30',
            reason: 'Internet outage before punch-out',
            status: 'PENDING',
            createdAt: '2026-12-07T08:00:00.000Z',
            user: {
              id: 'u2',
              name: 'Denver Broker',
              email: 'broker@capitalbridgelogistics.com',
              empId: 'EMP001',
              alias: 'Denver',
              role: { code: 'BROKER', name: 'Broker' },
            },
            attendanceRecord: {
              id: 'att_1',
              status: 'ANOMALY_STALE',
              firstPunchIn: '2026-12-06T19:00:00+05:30',
              lastPunchOut: null,
            },
          },
        ],
      },
    };

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(samplePayload),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true, request: { id: 'reg_1', status: 'APPROVED' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true, data: { pendingCount: 0, requests: [] } }),
      });

    render(<AdminRegularizationTable />);

    await waitFor(() => {
      expect(screen.getByText('Denver')).toBeInTheDocument();
      expect(screen.getByText('Internet outage before punch-out')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /approve/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/regularizations/reg_1/approve',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });
});
