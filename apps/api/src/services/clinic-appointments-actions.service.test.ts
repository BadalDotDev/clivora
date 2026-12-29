import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaidPaymentRecordMissingError } from './booking.errors';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from './clinic-appointments.helpers';
import {
  adminUserId,
  afterStart,
  appointmentId,
  beforeStart,
  clinicId,
  doctorId,
  m,
  makeActionsService,
  makeDetailRow,
  otherDoctorId,
  paymentId,
  resetMocks,
} from './clinic-appointments.test-utils';

beforeEach(() => {
  vi.restoreAllMocks();
  resetMocks();
});

describe('createClinicAppointmentsActionsService', () => {
  it('cancels paid appointment under clinic->doctor lock, flags refund, and notifies both', async () => {
    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow())
      .mockResolvedValueOnce(makeDetailRow({ status: 'cancelled', reason: 'Doctor unavailable' }));
    m.auditFindMany.mockResolvedValueOnce([{ entityId: paymentId }]).mockResolvedValueOnce([]);

    const res = await makeActionsService(beforeStart).cancelAppointment(
      clinicId,
      adminUserId,
      appointmentId,
      { reason: 'Doctor unavailable' },
    );
    expect(res.appointment.status).toBe('cancelled');
    expect(res.appointment.paymentStatus).toBe('paid');
    expect(res.refundRequired).toBe(true);
    expect(m.queryRaw).toHaveBeenNthCalledWith(
      1,
      expect.arrayContaining([expect.stringContaining('FOR SHARE')]),
      clinicId,
    );
    expect(m.queryRaw).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([expect.stringContaining('FOR UPDATE')]),
      doctorId,
      clinicId,
    );
    expect(m.recordRefundRequired).toHaveBeenCalledWith(expect.anything(), {
      clinicId,
      actorUserId: adminUserId,
      appointmentId,
      paymentId,
      amountPaise: 50000,
      reason: 'Doctor unavailable',
    });
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: adminUserId,
          action: 'appointment.cancelled_by_clinic_admin',
        }),
      }),
    );
    expect(m.sendEmail).toHaveBeenCalledTimes(2);
    const doctorEmail = m.sendEmail.mock.calls.find(([msg]) => msg.to === 'dr.asha@clivora.test');
    const patientEmail = m.sendEmail.mock.calls.find(([msg]) => msg.to === 'asha@clivora.test');
    expect(doctorEmail?.[0].text).toContain('cancelled by the clinic');
    expect(doctorEmail?.[0].text).toContain('Refund review required');
    expect(doctorEmail?.[0].text).not.toContain('asha@clivora.test');
    expect(patientEmail?.[0].text).toContain('cancelled by the clinic');
    expect(patientEmail?.[0].text).toContain('No refund has been processed yet');
  });

  it('keeps cancellation committed when both emails fail', async () => {
    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(
        makeDetailRow({
          paymentMode: 'pay_at_clinic',
          paymentStatus: 'due_at_clinic',
          payments: [],
        }),
      )
      .mockResolvedValueOnce(
        makeDetailRow({
          status: 'cancelled',
          paymentMode: 'pay_at_clinic',
          paymentStatus: 'due_at_clinic',
          payments: [],
        }),
      );
    m.sendEmail.mockRejectedValue(new Error('Brevo down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await makeActionsService().cancelAppointment(
      clinicId,
      adminUserId,
      appointmentId,
      {},
    );
    expect(res.appointment.status).toBe('cancelled');
    expect(res.refundRequired).toBe(false);
    expect(m.recordRefundRequired).not.toHaveBeenCalled();
  });

  it('fails safely if a paid appointment has no paid Payment record', async () => {
    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow({ paymentStatus: 'paid', payments: [] }));
    await expect(
      makeActionsService().cancelAppointment(clinicId, adminUserId, appointmentId, {}),
    ).rejects.toBeInstanceOf(PaidPaymentRecordMissingError);
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('completes and marks no-show only at or after start time and audits actorUserId', async () => {
    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow());
    await expect(
      makeActionsService(beforeStart).completeAppointment(clinicId, adminUserId, appointmentId),
    ).rejects.toBeInstanceOf(AppointmentNotStartedError);

    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow())
      .mockResolvedValueOnce(makeDetailRow({ status: 'completed' }));
    const completed = await makeActionsService(afterStart).completeAppointment(
      clinicId,
      adminUserId,
      appointmentId,
    );
    expect(completed.appointment.status).toBe('completed');
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: adminUserId,
          action: 'appointment.completed_by_clinic_admin',
        }),
      }),
    );

    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow())
      .mockResolvedValueOnce(makeDetailRow({ status: 'no_show' }));
    const noShow = await makeActionsService(afterStart).markNoShowAppointment(
      clinicId,
      adminUserId,
      appointmentId,
    );
    expect(noShow.appointment.status).toBe('no_show');
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('rejects disallowed statuses, doctor mismatch, and zero-row conflicts', async () => {
    for (const status of ['held', 'expired', 'cancelled', 'completed', 'no_show'] as const) {
      m.apptFindUnique
        .mockResolvedValueOnce({ id: appointmentId, doctorId })
        .mockResolvedValueOnce(makeDetailRow({ status }));
      await expect(
        makeActionsService(afterStart).cancelAppointment(clinicId, adminUserId, appointmentId, {}),
      ).rejects.toBeInstanceOf(AppointmentInvalidTransitionError);
    }

    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow({ doctorId: otherDoctorId }));
    await expect(
      makeActionsService(afterStart).completeAppointment(clinicId, adminUserId, appointmentId),
    ).rejects.toBeInstanceOf(AppointmentNotFoundError);

    m.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
    m.apptFindUnique
      .mockResolvedValueOnce({ id: appointmentId, doctorId })
      .mockResolvedValueOnce(makeDetailRow())
      .mockResolvedValueOnce({ status: 'cancelled' });
    await expect(
      makeActionsService(afterStart).completeAppointment(clinicId, adminUserId, appointmentId),
    ).rejects.toBeInstanceOf(AppointmentInvalidTransitionError);
    expect(m.sendEmail).not.toHaveBeenCalled();
  });
});
