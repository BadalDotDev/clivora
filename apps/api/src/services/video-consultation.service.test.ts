import { VIDEO_DOCTOR_UID, VIDEO_PATIENT_UID } from '@clivora/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppointmentNotFoundError } from './clinic-appointments.helpers';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import {
  ConsultationClosedError,
  ConsultationExpiredError,
  ConsultationNotOpenError,
  NotVirtualAppointmentError,
} from './video-consultation.errors';
import {
  makeVideoAppt,
  makeVideoHarness,
  testApptId,
  testClinicId,
  testEndsAt,
  testManageToken,
  testStartsAt,
  testUserId,
} from './video-consultation.test-utils';

beforeEach(() => vi.clearAllMocks());

describe('createVideoConsultationService', () => {
  it('signs doctor token outside transaction and preserves both join timestamps', async () => {
    const { service, tokenProvider, tx } = makeVideoHarness();
    const docRes = await service.joinAsDoctor(testClinicId, testUserId, testApptId);
    expect(docRes.credentials.uid).toBe(VIDEO_DOCTOR_UID);
    expect(docRes.consultation.status).toBe('live');
    expect(docRes.consultation.doctorJoinedAt).toBe('2026-12-30T09:50:00.000Z');
    expect(tx.auditLog.create).not.toHaveBeenCalled();

    const patRes = await service.joinAsPatient({
      clinicSlug: 'sunrise-clinic',
      manageToken: testManageToken,
    });
    expect(patRes.credentials.uid).toBe(VIDEO_PATIENT_UID);
    expect(patRes.consultation.doctorJoinedAt).toBe('2026-12-30T09:50:00.000Z');
    expect(patRes.consultation.patientJoinedAt).toBe('2026-12-30T09:50:00.000Z');
    expect(tokenProvider.issueToken).toHaveBeenCalledTimes(2);
  });

  it('rejects non-virtual, cross-doctor, early, expired, and closed consultations', async () => {
    const nonVirtual = makeVideoHarness(makeVideoAppt({ visitType: 'in_clinic' }));
    await expect(
      nonVirtual.service.joinAsDoctor(testClinicId, testUserId, testApptId),
    ).rejects.toThrow(NotVirtualAppointmentError);

    const otherDoctor = makeVideoHarness(
      makeVideoAppt({ doctorId: '99999999-9999-4999-8999-999999999999' }),
    );
    await expect(
      otherDoctor.service.joinAsDoctor(testClinicId, testUserId, testApptId),
    ).rejects.toThrow(AppointmentNotFoundError);

    const early = makeVideoHarness(makeVideoAppt(), new Date('2026-12-30T09:40:00.000Z'));
    await expect(early.service.joinAsDoctor(testClinicId, testUserId, testApptId)).rejects.toThrow(
      ConsultationNotOpenError,
    );

    const expired = makeVideoHarness(makeVideoAppt(), new Date('2026-12-30T10:59:45.000Z'));
    await expect(
      expired.service.joinAsDoctor(testClinicId, testUserId, testApptId),
    ).rejects.toThrow(ConsultationExpiredError);

    const ended = makeVideoHarness(
      makeVideoAppt({
        videoConsultation: {
          id: 'vc',
          channelName: 'clv_1',
          status: 'ended',
          doctorJoinedAt: testStartsAt,
          patientJoinedAt: null,
          endedAt: testEndsAt,
        },
      }),
    );
    await expect(ended.service.joinAsDoctor(testClinicId, testUserId, testApptId)).rejects.toThrow(
      ConsultationClosedError,
    );
  });

  it('returns generic 404 for invalid or expired patient manageToken', async () => {
    const expiredToken = makeVideoHarness(
      makeVideoAppt({ manageTokenExpiresAt: new Date('2026-12-29T00:00:00.000Z') }),
    );
    await expect(
      expiredToken.service.getPatientStatus({
        clinicSlug: 'sunrise-clinic',
        manageToken: testManageToken,
      }),
    ).rejects.toThrow(PublicResourceNotFoundError);

    const wrongToken = makeVideoHarness();
    await expect(
      wrongToken.service.getPatientStatus({
        clinicSlug: 'sunrise-clinic',
        manageToken: 'ffffffff'.repeat(8),
      }),
    ).rejects.toThrow(PublicResourceNotFoundError);
  });

  it('ends consultation by doctor and records audit event', async () => {
    const { service, tx } = makeVideoHarness();
    const res = await service.endAsDoctor(testClinicId, testUserId, testApptId);
    expect(res.consultation.status).toBe('ended');
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'video.ended_by_doctor', entityId: testApptId }),
      }),
    );
  });
});
