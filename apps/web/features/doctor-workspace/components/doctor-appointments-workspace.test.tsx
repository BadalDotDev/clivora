// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppToaster, notify } from '@/components/ui/toast';
import { DoctorAppointmentsWorkspace } from './doctor-appointments-workspace';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const apptId = '770e8400-e29b-41d4-a716-446655440000';
const mockRequest = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'doc-user-1', role: 'doctor', clinicId, email: 'doc@clivora.test' },
    authenticatedRequest: mockRequest,
  }),
}));

const sampleDetail = {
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
  doctor: { id: doctorId, name: 'Dr. Asha', specialty: 'General', slotMinutes: 30 },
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
      <DoctorAppointmentsWorkspace />
      <AppToaster />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockSearchParams = new URLSearchParams();
  mockRequest.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path === '/doctor/branches') {
      return { branches: [{ id: branchId, name: 'Main Branch', city: 'BLR', isActive: true }] };
    }
    if (path === '/doctor/availability') return { rules: [] };
    if (path === '/doctor/time-off') return { timeOffs: [], clinicTimezone: 'Asia/Kolkata' };
    if (path === '/doctor/appointments/overview') {
      return {
        overview: {
          clinicTimezone: 'Asia/Kolkata',
          todayDate: '2026-06-15',
          todayTotalActive: 2,
          todayConfirmed: 2,
          todayCompleted: 0,
          todayNoShow: 0,
          todayCancelled: 0,
          upcomingConfirmed: 3,
        },
      };
    }
    if (path.startsWith('/doctor/appointments?')) {
      return {
        appointments: [
          {
            id: apptId,
            bookingReference: '770E8400',
            status: 'confirmed',
            paymentMode: 'pay_at_clinic',
            paymentStatus: 'due_at_clinic',
            pricePaise: 50000,
            currency: 'INR',
            visitType: 'in_clinic',
            startsAt: sampleDetail.startsAt,
            endsAt: sampleDetail.endsAt,
            patient: sampleDetail.patient,
            doctor: { id: doctorId, name: 'Dr. Asha', specialty: 'General' },
            branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru' },
            service: { id: branchId, name: 'Consultation' },
            refundRequired: false,
          },
        ],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        clinicTimezone: 'Asia/Kolkata',
      };
    }
    if (path === `/doctor/appointments/${apptId}` && (!opts?.method || opts.method === 'GET')) {
      return { appointment: sampleDetail };
    }
    if (path === `/doctor/appointments/${apptId}/complete`) {
      return { appointment: { ...sampleDetail, status: 'completed' }, refundRequired: false };
    }
    throw new Error(`Unexpected request: ${path}`);
  });
});

afterEach(() => {
  notify.dismissAll();
  cleanup();
});

describe('DoctorAppointmentsWorkspace', () => {
  it('omits doctor filter and cancel controls while allowing complete on started appointments', async () => {
    renderWorkspace();

    await waitFor(() => {
      expect(screen.getAllByText('770E8400').length).toBeGreaterThan(0);
    });
    expect(screen.queryByLabelText('Doctor')).toBeNull();
    expect(screen.queryByText('Refund review')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Appointment details' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Mark completed' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Mark no-show' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /Cancel appointment/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reschedule/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mark completed' }));
    await waitFor(() => {
      expect(screen.getByText('Marked as completed.')).toBeTruthy();
    });
    expect(mockRequest).toHaveBeenCalledWith(`/doctor/appointments/${apptId}/complete`, {
      method: 'POST',
    });
  });

  it('hides complete and no-show buttons before start time', async () => {
    const baseImpl = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation(async (path: string, opts?: { method?: string }) => {
      if (path === `/doctor/appointments/${apptId}`) {
        return { appointment: { ...sampleDetail, startsAt: '2099-06-15T04:00:00.000Z' } };
      }
      return baseImpl(path, opts);
    });
    mockSearchParams = new URLSearchParams(`selected=${apptId}`);

    renderWorkspace();
    await waitFor(() => {
      expect(screen.getByText(/unlock once the appointment start time has passed/i)).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Mark completed' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark no-show' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel appointment/i })).toBeNull();
  });
});
