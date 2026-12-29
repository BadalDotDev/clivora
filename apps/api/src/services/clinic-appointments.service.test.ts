import { beforeEach, describe, expect, it } from 'vitest';
import { AppointmentNotFoundError, buildAppointmentsWhere } from './clinic-appointments.helpers';
import {
  appointmentId,
  branchId,
  clinicId,
  doctorId,
  m,
  makeDetailRow,
  makeReadService,
  paymentId,
  resetMocks,
  serviceId,
} from './clinic-appointments.test-utils';

beforeEach(() => {
  resetMocks();
});

describe('createClinicAppointmentsService', () => {
  it('computes overview counts using clinic timezone day boundaries', async () => {
    m.apptCount.mockResolvedValueOnce(1).mockResolvedValueOnce(5);
    m.auditFindMany.mockResolvedValueOnce([{ entityId: paymentId }]);
    const res = await makeReadService(new Date('2026-06-14T20:00:00.000Z')).getOverview(clinicId);
    // 2026-06-14T20:00Z is 2026-06-15 01:30 IST.
    expect(res.overview).toEqual({
      clinicTimezone: 'Asia/Kolkata',
      todayDate: '2026-06-15',
      todayTotalActive: 4,
      todayConfirmed: 3,
      todayCompleted: 2,
      todayNoShow: 1,
      todayCancelled: 1,
      upcomingConfirmed: 5,
      pendingRefundReviews: 1,
    });
    expect(m.apptGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          clinicId,
          startsAt: {
            gte: new Date('2026-06-14T18:30:00.000Z'),
            lt: new Date('2026-06-15T18:30:00.000Z'),
          },
        },
      }),
    );
  });

  it('builds tenant-scoped clinic-local date filters and safe UUID vs text search', () => {
    const where = buildAppointmentsWhere(clinicId, 'Asia/Kolkata', {
      dateFrom: '2026-06-15',
      dateTo: '2026-06-16',
      branchId,
      doctorId,
      serviceId,
      status: 'confirmed',
      visitType: 'in_clinic',
      paymentStatus: 'paid',
      search: appointmentId,
      page: 1,
      pageSize: 20,
    });
    expect(where).toMatchObject({
      clinicId,
      branchId,
      doctorId,
      serviceId,
      status: 'confirmed',
      visitType: 'in_clinic',
      paymentStatus: 'paid',
      startsAt: {
        gte: new Date('2026-06-14T18:30:00.000Z'),
        lt: new Date('2026-06-16T18:30:00.000Z'),
      },
    });
    expect(where.OR).toContainEqual({ id: appointmentId });

    const textWhere = buildAppointmentsWhere(clinicId, 'Asia/Kolkata', {
      search: 'Asha',
      page: 1,
      pageSize: 20,
    });
    expect(JSON.stringify(textWhere.OR)).not.toContain('startsWith');
    expect(textWhere.OR).toContainEqual({
      patient: { name: { contains: 'Asha', mode: 'insensitive' } },
    });
  });

  it('returns paginated list with refundRequired derived from audit_log', async () => {
    m.auditFindMany.mockResolvedValueOnce([{ entityId: paymentId }]);
    const res = await makeReadService().listAppointments(clinicId, { page: 2, pageSize: 10 });
    expect(m.apptFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clinicId }, skip: 10, take: 10 }),
    );
    expect(res.appointments[0]?.refundRequired).toBe(true);
    expect(res.pagination).toEqual({ page: 2, pageSize: 10, total: 1, totalPages: 1 });
  });

  it('returns detail with safe audit history and throws 404 for cross-clinic IDs', async () => {
    m.auditFindMany.mockResolvedValueOnce([{ entityId: paymentId }]).mockResolvedValueOnce([
      {
        id: paymentId,
        action: 'appointment.cancelled_by_clinic_admin',
        actorUserId: '990e8400-e29b-41d4-a716-446655440000',
        createdAt: new Date('2026-06-15T00:00:00.000Z'),
        details: { reason: 'Clinic closure' },
      },
    ]);
    const detail = await makeReadService().getAppointmentDetail(clinicId, appointmentId);
    expect(detail.appointment.bookingReference).toBe('770E8400');
    expect(detail.appointment.refundRequired).toBe(true);
    expect(detail.appointment.auditHistory[0]).toMatchObject({
      action: 'appointment.cancelled_by_clinic_admin',
      actorType: 'staff',
      reason: 'Clinic closure',
    });
    const serialized = JSON.stringify(detail);
    expect(serialized).not.toContain('manageTokenHash');
    expect(serialized).not.toContain('holdTokenHash');
    expect(serialized).not.toContain('otpVerifiedEmail');

    m.apptFindUnique.mockResolvedValueOnce(null);
    await expect(
      makeReadService().getAppointmentDetail(clinicId, appointmentId),
    ).rejects.toBeInstanceOf(AppointmentNotFoundError);
    expect(makeDetailRow().id).toBe(appointmentId);
  });
});
