// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorAppointmentsWorkspace } from './doctor-appointments-workspace';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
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

beforeEach(() => {
  vi.clearAllMocks();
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
});

afterEach(() => {
  cleanup();
});

describe('DoctorAppointmentsWorkspace date-range validation', () => {
  it('shows inline error for inverted date ranges without issuing a failing query', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <DoctorAppointmentsWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('No appointments match the current filters.')).toBeTruthy();
    });
    mockRequest.mockClear();

    const fromInput = screen.getByLabelText(/From \(Asia\/Kolkata\)/i) as HTMLInputElement;
    const toInput = screen.getByLabelText(/To \(Asia\/Kolkata\)/i) as HTMLInputElement;
    fireEvent.change(fromInput, { target: { value: '2026-06-20' } });
    fireEvent.change(toInput, { target: { value: '2026-06-10' } });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'End date must be on or after start date.',
      );
    });
    expect(fromInput.value).toBe('2026-06-20');
    expect(toInput.value).toBe('2026-06-10');
    expect(
      mockRequest.mock.calls.some(([p]) =>
        String(p).includes('dateFrom=2026-06-20&dateTo=2026-06-10'),
      ),
    ).toBe(false);

    fireEvent.change(toInput, { target: { value: '2026-06-25' } });
    await waitFor(() => {
      expect(screen.queryByText('End date must be on or after start date.')).toBeNull();
      expect(
        mockRequest.mock.calls.some(([p]) =>
          String(p).includes('dateFrom=2026-06-20&dateTo=2026-06-25'),
        ),
      ).toBe(true);
    });
  });
});
