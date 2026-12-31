import type {
  DoctorPostConsultationResponse,
  UpsertConsultationNoteInput,
  UpsertPrescriptionInput,
} from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';
import { lockClinicAndDoctorByIds } from './booking-hold.helpers';
import { AppointmentNotFoundError } from './clinic-appointments.helpers';
import {
  NoteNotAllowedError,
  parsePrescriptionItems,
  PrescriptionAlreadyPublishedError,
  PrescriptionNotFoundError,
  serializeConsultationNote,
  serializeFeedback,
  serializePrescription,
} from './post-consultation.helpers';
import { DOCTOR_POST_APPT_SELECT } from './post-consultation.notify';

function isAllowedWriteStatus(status: string): boolean {
  return status === 'confirmed' || status === 'completed';
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

async function lockAndLoadDoctorAppt(
  tx: Prisma.TransactionClient,
  clinicId: string,
  doctorId: string,
  appointmentId: string,
) {
  await lockClinicAndDoctorByIds(tx, clinicId, doctorId);
  const appt = await tx.appointment.findUnique({
    where: { id_clinicId: { id: appointmentId, clinicId } },
    select: DOCTOR_POST_APPT_SELECT,
  });
  if (!appt || appt.doctorId !== doctorId) throw new AppointmentNotFoundError();
  if (!isAllowedWriteStatus(appt.status)) throw new NoteNotAllowedError();
  return appt;
}

export async function runUpsertNoteTx(
  tx: Prisma.TransactionClient,
  params: {
    clinicId: string;
    doctorId: string;
    appointmentId: string;
    input: UpsertConsultationNoteInput;
  },
): Promise<DoctorPostConsultationResponse> {
  const { clinicId, doctorId, appointmentId, input } = params;
  const appt = await lockAndLoadDoctorAppt(tx, clinicId, doctorId, appointmentId);
  const data = {
    summary: input.summary,
    diagnosis: input.diagnosis ?? null,
    followUpAdvice: input.followUpAdvice ?? null,
    followUpDays: input.followUpDays ?? null,
  };
  const saved = await tx.consultationNote.upsert({
    where: { appointmentId_clinicId: { appointmentId: appt.id, clinicId } },
    update: data,
    create: { clinicId, appointmentId: appt.id, doctorId, ...data },
  });
  return {
    consultationNote: serializeConsultationNote(saved),
    prescription: appt.prescription ? serializePrescription(appt.prescription) : null,
    feedback: appt.feedback ? serializeFeedback(appt.feedback) : null,
  };
}

export async function runUpsertPrescriptionTx(
  tx: Prisma.TransactionClient,
  params: {
    clinicId: string;
    doctorId: string;
    appointmentId: string;
    input: UpsertPrescriptionInput;
  },
): Promise<DoctorPostConsultationResponse> {
  const { clinicId, doctorId, appointmentId, input } = params;
  const appt = await lockAndLoadDoctorAppt(tx, clinicId, doctorId, appointmentId);
  if (appt.prescription?.status === 'published') throw new PrescriptionAlreadyPublishedError();

  let saved;
  if (appt.prescription) {
    const res = await tx.prescription.updateMany({
      where: { appointmentId: appt.id, clinicId, status: 'draft' },
      data: { items: input.items, notes: input.notes ?? null },
    });
    if (res.count !== 1) throw new PrescriptionAlreadyPublishedError();
    saved = await tx.prescription.findUniqueOrThrow({
      where: { appointmentId_clinicId: { appointmentId: appt.id, clinicId } },
    });
  } else {
    try {
      saved = await tx.prescription.create({
        data: {
          clinicId,
          appointmentId: appt.id,
          doctorId,
          status: 'draft',
          items: input.items,
          notes: input.notes ?? null,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new PrescriptionAlreadyPublishedError();
      throw err;
    }
  }

  return {
    consultationNote: appt.consultationNote
      ? serializeConsultationNote(appt.consultationNote)
      : null,
    prescription: serializePrescription(saved),
    feedback: appt.feedback ? serializeFeedback(appt.feedback) : null,
  };
}

export async function runPublishPrescriptionTx(
  tx: Prisma.TransactionClient,
  params: {
    clinicId: string;
    doctorId: string;
    userId: string;
    appointmentId: string;
    publishedAt: Date;
  },
) {
  const { clinicId, doctorId, userId, appointmentId, publishedAt } = params;
  const appt = await lockAndLoadDoctorAppt(tx, clinicId, doctorId, appointmentId);
  if (!appt.prescription) throw new PrescriptionNotFoundError();
  if (appt.prescription.status === 'published') throw new PrescriptionAlreadyPublishedError();

  const res = await tx.prescription.updateMany({
    where: { appointmentId: appt.id, clinicId, status: 'draft' },
    data: { status: 'published', publishedAt },
  });
  if (res.count !== 1) throw new PrescriptionAlreadyPublishedError();

  const itemCount = parsePrescriptionItems(appt.prescription.items).length;
  await tx.auditLog.create({
    data: {
      clinicId,
      actorUserId: userId,
      action: 'prescription.published',
      entity: 'appointment',
      entityId: appt.id,
      details: { itemCount, publishedAt: publishedAt.toISOString() },
    },
  });

  const updated = await tx.prescription.findUniqueOrThrow({
    where: { appointmentId_clinicId: { appointmentId: appt.id, clinicId } },
  });
  return { appt, updated };
}
