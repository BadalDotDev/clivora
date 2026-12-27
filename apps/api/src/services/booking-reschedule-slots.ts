import type { RescheduleSlotsRequest, RescheduleSlotsResponse } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { isManageableStatus, isManageTokenExpired } from './booking-manage.helpers';
import {
  assertReschedulableState,
  RESCHEDULE_APPT_SELECT,
  resolveReplacementSlots,
  validateRescheduleEligibility,
} from './booking-reschedule.helpers';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.helpers';

export async function listRescheduleSlotsRecord(
  prisma: PrismaClient,
  input: RescheduleSlotsRequest,
  now: () => Date,
): Promise<RescheduleSlotsResponse> {
  const clinic = await prisma.clinic.findUnique({
    where: { slug: input.clinicSlug },
    select: { id: true },
  });
  if (!clinic) {
    verifyHoldTokenHash(input.manageToken, null);
    throw new PublicResourceNotFoundError('Appointment not found.');
  }

  const tokenHash = hashHoldToken(input.manageToken);
  const appt = await prisma.appointment.findFirst({
    where: { clinicId: clinic.id, manageTokenHash: tokenHash },
    select: RESCHEDULE_APPT_SELECT,
  });

  const currentTime = now();
  const tokenValid = verifyHoldTokenHash(input.manageToken, appt?.manageTokenHash ?? null);
  if (
    !appt ||
    !tokenValid ||
    isManageTokenExpired(appt.manageTokenExpiresAt, currentTime) ||
    !isManageableStatus(appt.status)
  ) {
    throw new PublicResourceNotFoundError('Appointment not found.');
  }

  assertReschedulableState(appt, currentTime);
  await validateRescheduleEligibility(prisma, clinic.id, appt);

  const currentStartsAtIso = appt.startsAt.toISOString();
  const available = await resolveReplacementSlots(prisma, clinic.id, appt, currentTime);
  const slots = available
    .filter((slot) => slot.startsAt !== currentStartsAtIso)
    .map(({ startsAt, endsAt, localDate, localStartTime, localEndTime }) => ({
      startsAt,
      endsAt,
      localDate,
      localStartTime,
      localEndTime,
    }));

  return {
    clinicTimezone: appt.clinic.timezone,
    slotMinutes: appt.doctor.slotMinutes,
    bufferMinutes: appt.doctor.bufferMinutes,
    slots,
  };
}
