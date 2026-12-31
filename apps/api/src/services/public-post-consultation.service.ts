import type {
  LookupManagedBookingInput,
  ManagedPostConsultationResponse,
  SubmitFeedbackInput,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { isManageableStatus, isManageTokenExpired } from './booking-manage.helpers';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import {
  FeedbackAlreadySubmittedError,
  FeedbackNotAllowedError,
  PrescriptionNotFoundError,
  serializeConsultationNote,
  serializeFeedback,
  serializePrescription,
} from './post-consultation.helpers';
import { renderPrescriptionPdfFromAppointment } from './post-consultation.pdf';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type PublicPostConsultationDeps = {
  prisma: PrismaClient;
  now?: () => Date;
};

const PUBLIC_POST_APPT_SELECT = {
  id: true,
  branchId: true,
  serviceId: true,
  doctorId: true,
  visitType: true,
  status: true,
  startsAt: true,
  manageTokenHash: true,
  manageTokenExpiresAt: true,
  branch: { select: { name: true, city: true, isActive: true } },
  service: { select: { name: true, isActive: true } },
  doctor: { select: { specialty: true, isActive: true, user: { select: { name: true } } } },
  patient: { select: { name: true } },
  consultationNote: true,
  prescription: true,
  feedback: true,
} as const;

export function createPublicPostConsultationService({
  prisma,
  now = () => new Date(),
}: PublicPostConsultationDeps) {
  async function loadManagedAppointment(input: LookupManagedBookingInput) {
    const clinic = await prisma.clinic.findUnique({
      where: { slug: input.clinicSlug },
      select: { id: true, name: true, slug: true, timezone: true },
    });
    if (!clinic) {
      verifyHoldTokenHash(input.manageToken, null);
      throw new PublicResourceNotFoundError('Appointment not found.');
    }

    const tokenHash = hashHoldToken(input.manageToken);
    const appt = await prisma.appointment.findFirst({
      where: { clinicId: clinic.id, manageTokenHash: tokenHash },
      select: PUBLIC_POST_APPT_SELECT,
    });

    const tokenValid = verifyHoldTokenHash(input.manageToken, appt?.manageTokenHash ?? null);
    if (
      !appt ||
      !tokenValid ||
      isManageTokenExpired(appt.manageTokenExpiresAt, now()) ||
      !isManageableStatus(appt.status)
    ) {
      throw new PublicResourceNotFoundError('Appointment not found.');
    }

    return { clinic, appt };
  }

  return {
    async getManagedPostConsultation(
      input: LookupManagedBookingInput,
    ): Promise<ManagedPostConsultationResponse> {
      const { clinic, appt } = await loadManagedAppointment(input);
      const publishedRx =
        appt.prescription && appt.prescription.status === 'published'
          ? {
              ...serializePrescription(appt.prescription),
              status: 'published' as const,
            }
          : null;

      const canFollowUp =
        appt.status === 'completed' &&
        appt.branch.isActive &&
        appt.service.isActive &&
        appt.doctor.isActive;

      return {
        consultationNote:
          appt.status === 'completed' && appt.consultationNote
            ? serializeConsultationNote(appt.consultationNote)
            : null,
        prescription: publishedRx,
        feedback: appt.feedback ? serializeFeedback(appt.feedback) : null,
        followUp: canFollowUp
          ? {
              clinicSlug: clinic.slug,
              branchId: appt.branchId,
              serviceId: appt.serviceId,
              doctorId: appt.doctorId,
              visitType: appt.visitType,
            }
          : null,
      };
    },

    async getManagedPrescriptionPdf(input: LookupManagedBookingInput) {
      const { clinic, appt } = await loadManagedAppointment(input);
      if (!appt.prescription || appt.prescription.status !== 'published') {
        throw new PrescriptionNotFoundError();
      }
      return renderPrescriptionPdfFromAppointment({
        clinicName: clinic.name,
        clinicTimezone: clinic.timezone,
        appointmentId: appt.id,
        startsAt: appt.startsAt,
        branch: appt.branch,
        service: appt.service,
        doctor: appt.doctor,
        patient: appt.patient,
        consultationNote: appt.status === 'completed' ? appt.consultationNote : null,
        prescription: { ...appt.prescription, status: 'published' },
      });
    },

    async submitFeedback(input: SubmitFeedbackInput) {
      const { clinic, appt } = await loadManagedAppointment({
        clinicSlug: input.clinicSlug,
        manageToken: input.manageToken,
      });
      if (appt.status !== 'completed') throw new FeedbackNotAllowedError();
      if (appt.feedback) throw new FeedbackAlreadySubmittedError();

      try {
        const created = await prisma.appointmentFeedback.create({
          data: {
            clinicId: clinic.id,
            appointmentId: appt.id,
            rating: input.rating,
            comment: input.comment?.trim() || null,
          },
        });
        return { feedback: serializeFeedback(created) };
      } catch (err) {
        if (
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: string }).code === 'P2002'
        ) {
          throw new FeedbackAlreadySubmittedError();
        }
        throw err;
      }
    },
  };
}
