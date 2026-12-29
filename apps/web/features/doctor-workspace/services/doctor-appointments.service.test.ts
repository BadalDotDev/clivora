import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  completeDoctorAppointment,
  getDoctorAppointmentDetail,
  getDoctorAppointmentOverview,
  listDoctorAppointments,
  listDoctorClosures,
  markNoShowDoctorAppointment,
} from './doctor-appointments.service';

const apptId = '770e8400-e29b-41d4-a716-446655440000';
const branchId = '220e8400-e29b-41d4-a716-446655440000';
const request = vi.fn();

const detail = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed',
  paymentMode: 'pay_at_clinic',
  paymentStatus: 'due_at_clinic',
  pricePaise: 50000,
  currency: 'INR',
  visitType: 'in_clinic',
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

beforeEach(() => {
  vi.clearAllMocks();
});

describe('doctor-appointments.service', () => {
  it('calls overview, list, detail, actions, and closures with AbortSignal and strict parsing', async () => {
    const controller = new AbortController();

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
      },
    });
    await getDoctorAppointmentOverview(request, controller.signal);
    expect(request).toHaveBeenLastCalledWith('/doctor/appointments/overview', {
      method: 'GET',
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({
      appointments: [],
      pagination: { page: 2, pageSize: 10, total: 0, totalPages: 0 },
      clinicTimezone: 'Asia/Kolkata',
    });
    await listDoctorAppointments(request, { status: 'confirmed', page: 2, pageSize: 10 });
    expect(request).toHaveBeenLastCalledWith(
      '/doctor/appointments?status=confirmed&page=2&pageSize=10',
      { method: 'GET' },
    );

    request.mockResolvedValueOnce({ appointment: detail });
    await getDoctorAppointmentDetail(request, apptId, controller.signal);
    expect(request).toHaveBeenLastCalledWith(`/doctor/appointments/${apptId}`, {
      method: 'GET',
      signal: controller.signal,
    });

    request.mockResolvedValueOnce({
      appointment: { ...detail, status: 'completed' },
      refundRequired: false,
    });
    await completeDoctorAppointment(request, apptId);
    expect(request).toHaveBeenLastCalledWith(`/doctor/appointments/${apptId}/complete`, {
      method: 'POST',
    });

    request.mockResolvedValueOnce({
      appointment: { ...detail, status: 'no_show' },
      refundRequired: false,
    });
    await markNoShowDoctorAppointment(request, apptId);
    expect(request).toHaveBeenLastCalledWith(`/doctor/appointments/${apptId}/no-show`, {
      method: 'POST',
    });

    request.mockResolvedValueOnce({ closures: [], clinicTimezone: 'Asia/Kolkata' });
    await listDoctorClosures(request, controller.signal);
    expect(request).toHaveBeenLastCalledWith('/doctor/closures', {
      method: 'GET',
      signal: controller.signal,
    });
  });

  it('rejects client-supplied doctorId or clinicId before sending a request', async () => {
    const withDoctorId = { doctorId: branchId } as unknown as Parameters<
      typeof listDoctorAppointments
    >[1];
    const withClinicId = { clinicId: branchId } as unknown as Parameters<
      typeof listDoctorAppointments
    >[1];
    await expect(listDoctorAppointments(request, withDoctorId)).rejects.toThrow();
    await expect(listDoctorAppointments(request, withClinicId)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
