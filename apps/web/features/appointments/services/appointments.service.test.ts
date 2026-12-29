import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { getAppointmentErrorMessage } from './appointment-errors';
import {
  cancelClinicAppointment,
  completeClinicAppointment,
  getAppointmentOverview,
  getClinicAppointmentDetail,
  listClinicAppointments,
  markNoShowClinicAppointment,
} from './appointments.service';

const apptId = '770e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const detail = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'online_test' as const,
  paymentStatus: 'paid' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: { id: branchId, name: 'Dr. Asha', specialty: 'General', slotMinutes: 30 },
  branch: { id: branchId, name: 'Main', city: 'Bengaluru', address: '12 MG', phone: null },
  service: { id: branchId, name: 'Consult', category: null },
  refundRequired: false,
  refundedPaise: 0,
  reason: null,
  createdAt: '2026-06-14T00:00:00.000Z',
  updatedAt: '2026-06-14T00:00:00.000Z',
  auditHistory: [],
};

describe('appointments service and errors', () => {
  it('calls exact endpoints, serializes filters, and validates responses', async () => {
    const request = vi.fn();
    request.mockResolvedValueOnce({
      overview: {
        clinicTimezone: 'Asia/Kolkata',
        todayDate: '2026-06-15',
        todayTotalActive: 1,
        todayConfirmed: 1,
        todayCompleted: 0,
        todayNoShow: 0,
        todayCancelled: 0,
        upcomingConfirmed: 2,
        pendingRefundReviews: 0,
      },
    });
    const controller = new AbortController();
    await getAppointmentOverview(request, controller.signal);
    expect(request).toHaveBeenCalledWith('/clinic/appointments/overview', {
      method: 'GET',
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({
      appointments: [],
      pagination: { page: 2, pageSize: 10, total: 0, totalPages: 0 },
      clinicTimezone: 'Asia/Kolkata',
    });
    await listClinicAppointments(request, { branchId, search: 'Asha', page: 2, pageSize: 10 });
    expect(request).toHaveBeenLastCalledWith(
      `/clinic/appointments?branchId=${branchId}&search=Asha&page=2&pageSize=10`,
      { method: 'GET' },
    );

    request.mockResolvedValueOnce({ appointment: detail });
    await getClinicAppointmentDetail(request, apptId);
    expect(request).toHaveBeenLastCalledWith(`/clinic/appointments/${apptId}`, { method: 'GET' });

    request.mockResolvedValueOnce({
      appointment: { ...detail, status: 'cancelled' },
      refundRequired: true,
    });
    await cancelClinicAppointment(request, apptId, { reason: 'Closed' });
    expect(request).toHaveBeenLastCalledWith(`/clinic/appointments/${apptId}/cancel`, {
      method: 'POST',
      body: { reason: 'Closed' },
    });

    request.mockResolvedValueOnce({
      appointment: { ...detail, status: 'completed' },
      refundRequired: false,
    });
    await completeClinicAppointment(request, apptId);
    request.mockResolvedValueOnce({
      appointment: { ...detail, status: 'no_show' },
      refundRequired: false,
    });
    await markNoShowClinicAppointment(request, apptId);
    expect(request).toHaveBeenLastCalledWith(`/clinic/appointments/${apptId}/no-show`, {
      method: 'POST',
    });
  });

  it('maps domain error codes safely without leaking internals', () => {
    expect(getAppointmentErrorMessage(new ApiError(404, 'appointment_not_found'))).toMatch(
      /could not be found/i,
    );
    expect(getAppointmentErrorMessage(new ApiError(409, 'appointment_not_started'))).toMatch(
      /once it has started/i,
    );
    expect(getAppointmentErrorMessage(new ApiError(409, 'invalid_status_transition'))).toMatch(
      /no longer allowed/i,
    );
    expect(getAppointmentErrorMessage(new Error('secret db crash'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
