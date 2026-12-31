// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { AppointmentsWorkspace } from './appointments-workspace';

const apptId = '770e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const mockRequest = vi.fn();

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'admin-1', role: 'clinic_admin', clinicId: branchId, email: 'admin@clivora.test' },
    authenticatedRequest: mockRequest,
  }),
}));

const sampleDetail = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'online_test' as const,
  paymentStatus: 'paid' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2020-06-15T04:00:00.000Z',
  endsAt: '2020-06-15T04:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: { id: branchId, name: 'Dr. Asha', specialty: 'General', slotMinutes: 30 },
  branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru', address: '12 MG', phone: null },
  service: { id: branchId, name: 'Consultation', category: null },
  refundRequired: false,
  refundedPaise: 0,
  reason: null,
  createdAt: '2020-06-14T00:00:00.000Z',
  updatedAt: '2020-06-14T00:00:00.000Z',
  auditHistory: [],
};

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppointmentsWorkspace />
      <AppToaster />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRequest.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path === '/clinic/settings') {
      return {
        clinic: {
          id: branchId,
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
          todayTotalActive: 3,
          todayConfirmed: 2,
          todayCompleted: 1,
          todayNoShow: 0,
          todayCancelled: 0,
          upcomingConfirmed: 4,
          pendingRefundReviews: 1,
        },
      };
    }
    if (path.startsWith('/clinic/appointments?')) {
      return {
        appointments: [
          {
            id: apptId,
            bookingReference: '770E8400',
            status: 'confirmed',
            paymentMode: 'online_test',
            paymentStatus: 'paid',
            pricePaise: 50000,
            currency: 'INR',
            visitType: 'in_clinic',
            startsAt: sampleDetail.startsAt,
            endsAt: sampleDetail.endsAt,
            patient: sampleDetail.patient,
            doctor: { id: branchId, name: 'Dr. Asha', specialty: 'General' },
            branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru' },
            service: { id: branchId, name: 'Consultation' },
            refundRequired: false,
          },
        ],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        clinicTimezone: 'Asia/Kolkata',
      };
    }
    if (path === `/clinic/appointments/${apptId}` && (!opts?.method || opts.method === 'GET')) {
      return { appointment: sampleDetail };
    }
    if (path === `/clinic/appointments/${apptId}/cancel`) {
      return {
        appointment: { ...sampleDetail, status: 'cancelled', refundRequired: true },
        refundRequired: true,
      };
    }
    throw new Error(`Unexpected request: ${path}`);
  });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('AppointmentsWorkspace', () => {
  it('renders overview metrics, opens details, confirms cancellation, and shows refund review notice', async () => {
    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Active today')).toBeTruthy();
      expect(screen.getAllByText('770E8400').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Appointment details' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Mark completed' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Mark no-show' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel appointment' }));
    expect(screen.getByText(/Confirm cancellation for booking 770E8400/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Schedule conflict' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));

    await waitFor(() => {
      expect(screen.getByText(/Appointment cancelled\. Refund review required/i)).toBeTruthy();
    });
    expect(mockRequest).toHaveBeenCalledWith(
      `/clinic/appointments/${apptId}/cancel`,
      expect.objectContaining({ method: 'POST', body: { reason: 'Schedule conflict' } }),
    );
  });
});
