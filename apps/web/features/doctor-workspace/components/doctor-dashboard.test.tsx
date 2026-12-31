// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorDashboard } from './doctor-dashboard';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const apptId = '770e8400-e29b-41d4-a716-446655440000';
const ruleId = '880e8400-e29b-41d4-a716-446655440000';
const leaveId = '990e8400-e29b-41d4-a716-446655440000';
const closureId = 'aa0e8400-e29b-41d4-a716-446655440000';
const mockRequest = vi.fn();

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'doc-user-1', role: 'doctor', clinicId, email: 'doc@clivora.test' },
    authenticatedRequest: mockRequest,
  }),
}));

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DoctorDashboard />
    </QueryClientProvider>,
  );
}

const sampleAppt = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T05:00:00.000Z',
  endsAt: '2026-06-15T05:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: { id: doctorId, name: 'Dr. Asha', specialty: 'General' },
  branch: { id: branchId, name: 'Main Branch', city: 'Bengaluru' },
  service: { id: branchId, name: 'Consultation' },
  refundRequired: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRequest.mockImplementation(async (path: string) => {
    if (path === '/doctor/appointments/overview') {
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
        },
      };
    }
    if (path.startsWith('/doctor/appointments?')) {
      return {
        appointments: [sampleAppt],
        pagination: { page: 1, pageSize: 5, total: 1, totalPages: 1 },
        clinicTimezone: 'Asia/Kolkata',
      };
    }
    if (path === `/doctor/appointments/${apptId}`) {
      return {
        appointment: {
          ...sampleAppt,
          doctor: { ...sampleAppt.doctor, slotMinutes: 30 },
          branch: { ...sampleAppt.branch, address: '12 MG', phone: null },
          service: { ...sampleAppt.service, category: null },
          refundedPaise: 0,
          reason: null,
          createdAt: '2026-06-14T00:00:00.000Z',
          updatedAt: '2026-06-14T00:00:00.000Z',
          auditHistory: [],
        },
      };
    }
    if (path === '/doctor/branches')
      return { branches: [{ id: branchId, name: 'Main Branch', city: 'BLR', isActive: true }] };
    if (path === '/doctor/availability')
      return {
        rules: [
          {
            id: ruleId,
            doctorId,
            branchId,
            weekday: 1,
            startTime: '09:00',
            endTime: '13:00',
            createdAt: '2026-06-01T00:00:00.000Z',
          },
        ],
      };
    if (path === '/doctor/time-off')
      return {
        clinicTimezone: 'Asia/Kolkata',
        timeOffs: [
          {
            id: leaveId,
            doctorId,
            branchId: null,
            startsOn: '2026-06-20',
            endsOn: '2026-06-21',
            reason: 'Conference',
            createdAt: '2026-06-01T00:00:00.000Z',
          },
        ],
      };
    if (path === '/doctor/closures')
      return {
        clinicTimezone: 'Asia/Kolkata',
        closures: [
          {
            id: closureId,
            doctorId: null,
            branchId: null,
            startsOn: '2026-06-25',
            endsOn: '2026-06-25',
            reason: 'Holiday',
            createdAt: '2026-06-01T00:00:00.000Z',
          },
        ],
      };
    throw new Error(`Unexpected request: ${path}`);
  });
});

afterEach(() => {
  cleanup();
});

describe('DoctorDashboard', () => {
  it('renders live metrics without refund review, upcoming appointments, and schedule snapshot', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Active today')).toBeTruthy();
      expect(screen.getByText(/Asha Rao · Consultation/)).toBeTruthy();
      expect(screen.getByText('09:00 – 13:00')).toBeTruthy();
      expect(screen.getByText(/Conference/)).toBeTruthy();
      expect(screen.getByText(/Holiday/)).toBeTruthy();
    });

    expect(mockRequest).toHaveBeenCalledWith(
      '/doctor/appointments?status=confirmed&upcomingOnly=true&page=1&pageSize=5',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(screen.queryByText('Refund review')).toBeNull();
    expect(screen.getByRole('link', { name: 'Manage availability' }).getAttribute('href')).toBe(
      '/doctor/availability',
    );
    expect(screen.getByRole('link', { name: 'Manage time off' }).getAttribute('href')).toBe(
      '/doctor/time-off',
    );
    expect(screen.queryByRole('link', { name: 'Open' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View details for Asha Rao' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Appointment details' })).toBeTruthy();
      expect(screen.getByText('Ref: 770E8400')).toBeTruthy();
    });
  });

  it('shows error state with retry button when overview request fails', async () => {
    let fail = true;
    const baseImpl = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation(async (path: string) => {
      if (path === '/doctor/appointments/overview' && fail) throw new Error('network');
      return baseImpl(path);
    });

    renderDashboard();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      expect(mockRequest).toHaveBeenCalledWith(
        '/doctor/appointments?status=confirmed&upcomingOnly=true&page=1&pageSize=5',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => {
      const overview = screen.getByRole('region', { name: 'Doctor appointment overview' });
      expect(within(overview).getByText('3')).toBeTruthy();
    });
  });
});
