import type {
  DoctorPostConsultationResponse,
  UpsertConsultationNoteInput,
  UpsertPrescriptionInput,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { resolveDoctorForUser } from './availability.helpers';
import { AppointmentNotFoundError } from './clinic-appointments.helpers';
import type { createEmailService } from './email.service';
import {
  PrescriptionNotFoundError,
  serializeConsultationNote,
  serializeFeedback,
  serializePrescription,
} from './post-consultation.helpers';
import { DOCTOR_POST_APPT_SELECT, notifyPrescriptionPublished } from './post-consultation.notify';
import { renderPrescriptionPdfFromAppointment } from './post-consultation.pdf';
import {
  runPublishPrescriptionTx,
  runUpsertNoteTx,
  runUpsertPrescriptionTx,
} from './post-consultation.tx';

type PostConsultationServiceDeps = {
  prisma: PrismaClient;
  emailService?: ReturnType<typeof createEmailService>;
  now?: () => Date;
};

export function createPostConsultationService({
  prisma,
  emailService,
  now = () => new Date(),
}: PostConsultationServiceDeps) {
  async function loadDoctorAppointment(clinicId: string, userId: string, appointmentId: string) {
    const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
    const appt = await prisma.appointment.findFirst({
      where: { id: appointmentId, clinicId, doctorId: doctor.id },
      select: DOCTOR_POST_APPT_SELECT,
    });
    if (!appt) throw new AppointmentNotFoundError();
    return { doctor, appt };
  }

  return {
    async getDoctorPostConsultation(
      clinicId: string,
      userId: string,
      appointmentId: string,
    ): Promise<DoctorPostConsultationResponse> {
      const { appt } = await loadDoctorAppointment(clinicId, userId, appointmentId);
      return {
        consultationNote: appt.consultationNote
          ? serializeConsultationNote(appt.consultationNote)
          : null,
        prescription: appt.prescription ? serializePrescription(appt.prescription) : null,
        feedback: appt.feedback ? serializeFeedback(appt.feedback) : null,
      };
    },

    async upsertConsultationNote(
      clinicId: string,
      userId: string,
      appointmentId: string,
      input: UpsertConsultationNoteInput,
    ): Promise<DoctorPostConsultationResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      return prisma.$transaction((tx) =>
        runUpsertNoteTx(tx, { clinicId, doctorId: doctor.id, appointmentId, input }),
      );
    },

    async upsertPrescription(
      clinicId: string,
      userId: string,
      appointmentId: string,
      input: UpsertPrescriptionInput,
    ): Promise<DoctorPostConsultationResponse> {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      return prisma.$transaction((tx) =>
        runUpsertPrescriptionTx(tx, { clinicId, doctorId: doctor.id, appointmentId, input }),
      );
    },

    async publishPrescription(clinicId: string, userId: string, appointmentId: string) {
      const doctor = await resolveDoctorForUser(prisma, clinicId, userId);
      const { appt, updated } = await prisma.$transaction((tx) =>
        runPublishPrescriptionTx(tx, {
          clinicId,
          doctorId: doctor.id,
          userId,
          appointmentId,
          publishedAt: now(),
        }),
      );

      notifyPrescriptionPublished(emailService, {
        appointmentId: appt.id,
        clinicName: appt.clinic.name,
        patientEmail: appt.patient?.email,
      });

      return {
        consultationNote: appt.consultationNote
          ? serializeConsultationNote(appt.consultationNote)
          : null,
        prescription: serializePrescription(updated),
        feedback: appt.feedback ? serializeFeedback(appt.feedback) : null,
      };
    },

    async getDoctorPrescriptionPdf(clinicId: string, userId: string, appointmentId: string) {
      const { appt } = await loadDoctorAppointment(clinicId, userId, appointmentId);
      if (!appt.prescription) throw new PrescriptionNotFoundError();
      return renderPrescriptionPdfFromAppointment({
        clinicName: appt.clinic.name,
        clinicTimezone: appt.clinic.timezone,
        appointmentId: appt.id,
        startsAt: appt.startsAt,
        branch: appt.branch,
        service: appt.service,
        doctor: appt.doctor,
        patient: appt.patient,
        consultationNote: appt.consultationNote,
        prescription: appt.prescription,
      });
    },
  };
}
