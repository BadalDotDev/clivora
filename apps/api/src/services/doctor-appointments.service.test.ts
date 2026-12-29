import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from './clinic-appointments.helpers';
import { createDoctorAppointmentsService } from './doctor-appointments.service';
import {
  apptId,
  baseApptRow,
  branchId,
  clinicId,
  doctorId,
  makeDoctorServicePrismaMock,
  otherDoctorId,
  userId,
} from './doctor-appointments.test-utils';

const lockSpy = vi.fn().mockResolvedValue(undefined);
vi.mock('./booking-hold.helpers', () => ({
  lockClinicAndDoctorByIds: (...args: unknown[]) => lockSpy(...args),
}));

beforeEach(() => vi.clearAllMocks());

describe('doctorAppointmentsService', () => {
  it('returns doctor-scoped overview without pendingRefundReviews', async () => {
    const { prisma, raw } = makeDoctorServicePrismaMock();
    const service = createDoctorAppointmentsService({
      prisma,
      now: () => new Date('2026-06-15T06:00:00.000Z'),
    });
    const res = await service.getOverview(clinicId, userId);
    expect(res.overview).toMatchObject({
      clinicTimezone: 'Asia/Kolkata',
      todayDate: '2026-06-15',
      todayConfirmed: 2,
      todayCompleted: 1,
      todayTotalActive: 3,
    });
    expect('pendingRefundReviews' in res.overview).toBe(false);
    expect(raw.appointment.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ clinicId, doctorId }) }),
    );
  });

  it('scopes listAppointments to clinicId + doctorId and enforces server-side upcomingOnly', async () => {
    const currentTime = new Date('2026-06-15T06:00:00.000Z');
    const { prisma, raw } = makeDoctorServicePrismaMock();
    const service = createDoctorAppointmentsService({ prisma, now: () => currentTime });
    await service.listAppointments(clinicId, userId, {
      status: 'confirmed',
      upcomingOnly: true,
      page: 1,
      pageSize: 5,
    });
    expect(raw.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            expect.objectContaining({ clinicId, doctorId, status: 'confirmed' }),
            { startsAt: { gte: currentTime } },
          ],
        },
      }),
    );
  });

  it('returns safe patient detail without sensitive fields and 404 for cross-clinic/doctor', async () => {
    const { prisma, raw } = makeDoctorServicePrismaMock();
    const service = createDoctorAppointmentsService({ prisma });
    const res = await service.getAppointmentDetail(clinicId, userId, apptId);
    expect(res.appointment.patient).toEqual(baseApptRow.patient);
    const json = JSON.stringify(res);
    for (const forbidden of [
      'manageTokenHash',
      'holdTokenHash',
      'otpVerifiedAt',
      'otpVerifiedEmail',
      'codeHash',
      'providerPaymentId',
    ]) {
      expect(json).not.toContain(forbidden);
    }

    raw.appointment.findUnique.mockResolvedValueOnce({ ...baseApptRow, doctorId: otherDoctorId });
    await expect(service.getAppointmentDetail(clinicId, userId, apptId)).rejects.toBeInstanceOf(
      AppointmentNotFoundError,
    );
    raw.appointment.findUnique.mockResolvedValueOnce(null);
    await expect(service.getAppointmentDetail(clinicId, userId, apptId)).rejects.toBeInstanceOf(
      AppointmentNotFoundError,
    );
  });

  it('completes and marks no-show under lock with doctor audit actions and guards', async () => {
    const { prisma, tx } = makeDoctorServicePrismaMock();
    const early = createDoctorAppointmentsService({
      prisma,
      now: () => new Date('2026-06-15T03:00:00.000Z'),
    });
    await expect(early.markNoShowAppointment(clinicId, userId, apptId)).rejects.toBeInstanceOf(
      AppointmentNotStartedError,
    );

    const started = createDoctorAppointmentsService({
      prisma,
      now: () => new Date('2026-06-15T05:00:00.000Z'),
    });
    await started.completeAppointment(clinicId, userId, apptId);
    expect(lockSpy).toHaveBeenCalledWith(tx, clinicId, doctorId);
    expect(tx.appointment.updateMany).toHaveBeenCalledWith({
      where: { id: apptId, clinicId, doctorId, status: 'confirmed' },
      data: { status: 'completed' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId,
        actorUserId: userId,
        action: 'appointment.completed_by_doctor',
        entityId: apptId,
      }),
    });

    await started.markNoShowAppointment(clinicId, userId, apptId);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'appointment.marked_no_show_by_doctor' }),
    });

    tx.appointment.findUnique.mockResolvedValueOnce({ ...baseApptRow, status: 'cancelled' });
    await expect(started.completeAppointment(clinicId, userId, apptId)).rejects.toBeInstanceOf(
      AppointmentInvalidTransitionError,
    );

    tx.appointment.updateMany.mockResolvedValueOnce({ count: 0 });
    tx.appointment.findUnique
      .mockResolvedValueOnce(baseApptRow)
      .mockResolvedValueOnce({ status: 'confirmed', doctorId: otherDoctorId });
    await expect(started.completeAppointment(clinicId, userId, apptId)).rejects.toBeInstanceOf(
      AppointmentNotFoundError,
    );
  });

  it('filters closures to clinic-wide + assigned branches and handles empty assignments', async () => {
    const { prisma, raw } = makeDoctorServicePrismaMock();
    const service = createDoctorAppointmentsService({ prisma });
    await service.listDoctorClosures(clinicId, userId);
    expect(raw.timeOff.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          clinicId,
          doctorId: null,
          OR: [{ branchId: null }, { branchId: { in: [branchId] } }],
        },
      }),
    );

    raw.doctorBranch.findMany.mockResolvedValueOnce([]);
    const empty = await service.listDoctorClosures(clinicId, userId);
    expect(empty).toEqual({ closures: [], clinicTimezone: 'Asia/Kolkata' });
    expect(raw.timeOff.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { clinicId, doctorId: null, OR: [{ branchId: null }] },
      }),
    );
  });
});
