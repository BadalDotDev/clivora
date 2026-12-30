import type {
  PatientVideoAuthInput,
  VideoEndResponse,
  VideoJoinResponse,
  VideoStatusResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { resolveDoctorForUser } from './availability.helpers';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { isManageTokenExpired } from './booking-manage.helpers';
import { AppointmentNotFoundError } from './clinic-appointments.helpers';
import { verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';
import {
  assertJoinEligible,
  buildJoinResponse,
  endConsultationByDoctorTx,
  recordParticipantJoin,
  resolvePatientVideoAppt,
  type VideoJoinTxResult,
} from './video-consultation-core';
import { NotVirtualAppointmentError } from './video-consultation.errors';
import {
  serializeAppointmentSummary,
  serializeSessionSummary,
  VIDEO_APPT_SELECT,
} from './video-consultation.helpers';
import type { VideoTokenProvider } from './video-token.provider';

type VideoServiceDeps = {
  prisma: PrismaClient;
  tokenProvider: VideoTokenProvider;
  now?: () => Date;
};

export function createVideoConsultationService({
  prisma,
  tokenProvider,
  now = () => new Date(),
}: VideoServiceDeps) {
  return {
    async getDoctorStatus(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<VideoStatusResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const appt = await prisma.appointment.findUnique({
        where: { id_clinicId: { id: appointmentId, clinicId } },
        select: VIDEO_APPT_SELECT,
      });
      if (!appt || appt.doctorId !== doctor.id) throw new AppointmentNotFoundError();
      if (appt.visitType !== 'virtual') throw new NotVirtualAppointmentError();
      return {
        consultation: serializeSessionSummary(
          appt.videoConsultation,
          appt.status,
          appt.startsAt,
          appt.endsAt,
          now(),
        ),
        appointment: serializeAppointmentSummary(appt),
      };
    },

    async joinAsDoctor(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<VideoJoinResponse> {
      tokenProvider.assertConfigured();
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const txRes = await prisma.$transaction<VideoJoinTxResult>(async (tx) => {
        await lockClinicAndDoctorByIds(tx, clinicId, doctor.id);
        const currentTime = now();
        const appt = await tx.appointment.findUnique({
          where: { id_clinicId: { id: appointmentId, clinicId } },
          select: VIDEO_APPT_SELECT,
        });
        if (!appt || appt.doctorId !== doctor.id) throw new AppointmentNotFoundError();
        const ttlSeconds = assertJoinEligible(appt, currentTime);
        const consultation = await recordParticipantJoin(
          tx,
          clinicId,
          appt.id,
          'doctor',
          currentTime,
        );
        return {
          consultation,
          appointment: appt,
          channelName: consultation.channelName,
          ttlSeconds,
          issuedAt: currentTime,
        };
      });
      return buildJoinResponse(tokenProvider, txRes, 'doctor');
    },

    async endAsDoctor(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<VideoEndResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const result = await prisma.$transaction(async (tx) => {
        await lockClinicAndDoctorByIds(tx, clinicId, doctor.id);
        return endConsultationByDoctorTx(tx, {
          clinicId,
          doctorId: doctor.id,
          userId,
          appointmentId,
          now: now(),
        });
      });
      if (!result) throw new AppointmentNotFoundError();
      return result;
    },

    async getPatientStatus(input: PatientVideoAuthInput): Promise<VideoStatusResponse> {
      const currentTime = now();
      const { appt } = await resolvePatientVideoAppt(prisma, input, currentTime);
      if (appt.visitType !== 'virtual') throw new NotVirtualAppointmentError();
      return {
        consultation: serializeSessionSummary(
          appt.videoConsultation,
          appt.status,
          appt.startsAt,
          appt.endsAt,
          currentTime,
        ),
        appointment: serializeAppointmentSummary(appt),
      };
    },

    async joinAsPatient(input: PatientVideoAuthInput): Promise<VideoJoinResponse> {
      tokenProvider.assertConfigured();
      const { clinicId, appt: initial } = await resolvePatientVideoAppt(prisma, input, now());
      const txRes = await prisma.$transaction<VideoJoinTxResult>(async (tx) => {
        await lockClinicAndDoctorByIds(tx, clinicId, initial.doctorId);
        const currentTime = now();
        const appt = await tx.appointment.findUnique({
          where: { id_clinicId: { id: initial.id, clinicId } },
          select: VIDEO_APPT_SELECT,
        });
        const valid = verifyHoldTokenHash(input.manageToken, appt?.manageTokenHash ?? null);
        if (!appt || !valid || isManageTokenExpired(appt.manageTokenExpiresAt, currentTime)) {
          throw new PublicResourceNotFoundError('Consultation not found.');
        }
        const ttlSeconds = assertJoinEligible(appt, currentTime);
        const consultation = await recordParticipantJoin(
          tx,
          clinicId,
          appt.id,
          'patient',
          currentTime,
        );
        return {
          consultation,
          appointment: appt,
          channelName: consultation.channelName,
          ttlSeconds,
          issuedAt: currentTime,
        };
      });
      return buildJoinResponse(tokenProvider, txRes, 'patient');
    },
  };
}
