import type { Prisma } from '../../generated/prisma/client';
import { verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export type VerifiedHoldContext = {
  clinicId: string;
  clinicName: string;
  clinicTimezone: string;
  doctorId: string;
};

/**
 * Resolves clinic by approved public slug, locates the appointment within that clinic,
 * and verifies hold ownership with constant-time hash comparison.
 * Returns identical 404 errors for unknown clinics, missing holds, cross-clinic holds,
 * and invalid tokens.
 */
export async function resolveVerifiedHold(
  prisma: Pick<Prisma.TransactionClient, 'clinic' | 'appointment'>,
  clinicSlug: string,
  holdId: string,
  holdToken: string,
): Promise<VerifiedHoldContext> {
  const clinic = await prisma.clinic.findUnique({
    where: { slug: clinicSlug },
    select: { id: true, name: true, timezone: true },
  });
  if (!clinic) {
    throw new PublicResourceNotFoundError('Hold not found.');
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id_clinicId: { id: holdId, clinicId: clinic.id } },
    select: { id: true, clinicId: true, doctorId: true, holdTokenHash: true },
  });

  if (!appointment || !verifyHoldTokenHash(holdToken, appointment.holdTokenHash)) {
    throw new PublicResourceNotFoundError('Hold not found.');
  }

  return {
    clinicId: clinic.id,
    clinicName: clinic.name,
    clinicTimezone: clinic.timezone,
    doctorId: appointment.doctorId,
  };
}

/**
 * Acquires locks in global order (clinic FOR SHARE -> doctor FOR UPDATE).
 * Locks only the doctors row on the second statement.
 */
export async function lockClinicAndDoctorByIds(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  clinicId: string,
  doctorId: string,
): Promise<void> {
  await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "clinics"
    WHERE "id" = ${clinicId}::uuid
    FOR SHARE
  `;
  await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "doctors"
    WHERE "id" = ${doctorId}::uuid AND "clinic_id" = ${clinicId}::uuid
    FOR UPDATE
  `;
}

export async function upsertClinicGuestPatient(
  tx: Pick<Prisma.TransactionClient, 'patient'>,
  clinicId: string,
  patient: { name: string; email: string; phone: string },
): Promise<{ id: string }> {
  return tx.patient.upsert({
    where: { clinicId_email: { clinicId, email: patient.email } },
    create: { clinicId, name: patient.name, email: patient.email, phone: patient.phone },
    update: { name: patient.name, phone: patient.phone },
    select: { id: true },
  });
}
