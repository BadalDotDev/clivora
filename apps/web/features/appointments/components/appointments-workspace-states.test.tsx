// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { AppointmentActionControls } from './appointment-action-controls';
import { AppointmentsWorkspace } from './appointments-workspace';

const mockRequest = vi.fn();
vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'admin-1', role: 'clinic_admin', clinicId: '220e8400-e29b-41d4-a716-446655440000' },
    authenticatedRequest: mockRequest,
  }),
}));

const futureAppt = {
  id: '770e8400-e29b-41d4-a716-446655440000',
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2099-06-15T04:00:00.000Z',
  endsAt: '2099-06-15T04:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: {
    id: '330e8400-e29b-41d4-a716-446655440000',
    name: 'Dr. Asha',
    specialty: 'General',
    slotMinutes: 30,
  },
  branch: {
    id: '220e8400-e29b-41d4-a716-446655440000',
    name: 'Main',
    city: 'Bengaluru',
    address: '12 MG',
    phone: null,
  },
  service: { id: '550e8400-e29b-41d4-a716-446655440000', name: 'Consult', category: null },
  refundRequired: false,
  refundedPaise: 0,
  reason: null,
  createdAt: '2026-06-14T00:00:00.000Z',
  updatedAt: '2026-06-14T00:00:00.000Z',
  auditHistory: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
});

describe('Appointment states and guarded actions', () => {
  it('hides complete/no-show before start time and disables controls when busy', () => {
    const { rerender } = render(
      <AppointmentActionControls
        appointment={futureAppt}
        isBusy={false}
        onComplete={vi.fn()}
        onNoShow={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Mark completed' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark no-show' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel appointment' })).toBeTruthy();

    rerender(
      <AppointmentActionControls
        appointment={futureAppt}
        isBusy={true}
        onComplete={vi.fn()}
        onNoShow={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      (screen.getByRole('button', { name: 'Cancel appointment' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('shows empty state, retryable error state, and applies presets', async () => {
    let failList = true;
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/clinic/settings') {
        return {
          clinic: {
            id: futureAppt.branch.id,
            name: 'Sunrise',
            slug: 'sunrise',
            timezone: 'Asia/Kolkata',
            cancellationHours: 24,
            minNoticeHours: 2,
            paymentMode: 'online_test',
            isDemo: true,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        };
      }
      if (path === '/clinic/branches') return { branches: [] };
      if (path === '/clinic/doctors') return { doctors: [] };
      if (path === '/clinic/services') return { services: [] };
      if (path === '/clinic/appointments/overview') {
        return {
          overview: {
            clinicTimezone: 'Asia/Kolkata',
            todayDate: '2026-06-15',
            todayTotalActive: 0,
            todayConfirmed: 0,
            todayCompleted: 0,
            todayNoShow: 0,
            todayCancelled: 0,
            upcomingConfirmed: 0,
            pendingRefundReviews: 0,
          },
        };
      }
      if (failList) throw new ApiError(500, 'internal_error');
      return {
        appointments: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
        clinicTimezone: 'Asia/Kolkata',
      };
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AppointmentsWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    });
    failList = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByText('No appointments found')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
    await waitFor(() => {
      expect(
        mockRequest.mock.calls.some(
          ([p]) => typeof p === 'string' && p.includes('status=confirmed'),
        ),
      ).toBe(true);
    });
  });
});
