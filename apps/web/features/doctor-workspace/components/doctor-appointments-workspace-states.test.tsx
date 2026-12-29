// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorAppointmentsWorkspace } from './doctor-appointments-workspace';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const apptId = '770e8400-e29b-41d4-a716-446655440000';
const mockRequest = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'doc-user-1', role: 'doctor', clinicId, email: 'doc@clivora.test' },
    authenticatedRequest: mockRequest,
  }),
}));

const sampleRow = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2020-06-15T04:00:00.000Z',
  endsAt: '2020-06-15T04:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: { id: doctorId, name: 'Dr. Asha', specialty: 'General' },
  branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru' },
  service: { id: branchId, name: 'Consultation' },
  refundRequired: false,
};

function renderWorkspace() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DoctorAppointmentsWorkspace />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('DoctorAppointmentsWorkspace states', () => {
  it('shows empty state when no appointments match filters', async () => {
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/doctor/branches') return { branches: [] };
      if (path === '/doctor/availability') return { rules: [] };
      if (path === '/doctor/time-off') return { timeOffs: [], clinicTimezone: 'Asia/Kolkata' };
      if (path === '/doctor/appointments/overview') {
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
          },
        };
      }
      return {
        appointments: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
        clinicTimezone: 'Asia/Kolkata',
      };
    });

    renderWorkspace();
    await waitFor(() => {
      expect(screen.getByText('No appointments match the current filters.')).toBeTruthy();
    });
  });

  it('supports error retry and pagination navigation', async () => {
    let fail = true;
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/doctor/branches') return { branches: [] };
      if (path === '/doctor/availability') return { rules: [] };
      if (path === '/doctor/time-off') return { timeOffs: [], clinicTimezone: 'Asia/Kolkata' };
      if (path === '/doctor/appointments/overview') {
        return {
          overview: {
            clinicTimezone: 'Asia/Kolkata',
            todayDate: '2026-06-15',
            todayTotalActive: 25,
            todayConfirmed: 25,
            todayCompleted: 0,
            todayNoShow: 0,
            todayCancelled: 0,
            upcomingConfirmed: 25,
          },
        };
      }
      if (path.startsWith('/doctor/appointments?')) {
        if (fail) throw new Error('network');
        return {
          appointments: [sampleRow],
          pagination: { page: 1, pageSize: 20, total: 25, totalPages: 2 },
          clinicTimezone: 'Asia/Kolkata',
        };
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    renderWorkspace();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    });

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      expect(screen.getByText('Page 1 of 2 (25 total)')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mockRequest).toHaveBeenCalledWith(
        '/doctor/appointments?page=2&pageSize=20',
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });
});
