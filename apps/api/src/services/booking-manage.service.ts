import type { LookupManagedBookingInput, LookupManagedBookingResponse } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import {
  isManageableStatus,
  isManageTokenExpired,
  MANAGED_APPT_SELECT,
  MANAGED_CLINIC_SELECT,
  toManagedBookingDetails,
} from './booking-manage.helpers';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type BookingManageServiceDependencies = {
  prisma: Pick<PrismaClient, 'clinic' | 'appointment'>;
  now?: () => Date;
};

/**
 * Looks up a finalized appointment strictly within the clinic resolved from `clinicSlug`,
 * verifying the private management token in constant time via the existing SHA-256 hash
 * helper. Returns identical 404 errors for unknown clinics, invalid/cross-clinic/expired
 * tokens, and non-manageable statuses (`held`, `expired`).
 */
export function createBookingManageService({
  prisma,
  now = () => new Date(),
}: BookingManageServiceDependencies) {
  return {
    async lookupBookingByManageToken(
      input: LookupManagedBookingInput,
    ): Promise<LookupManagedBookingResponse> {
      const clinic = await prisma.clinic.findUnique({
        where: { slug: input.clinicSlug },
        select: MANAGED_CLINIC_SELECT,
      });
      if (!clinic) {
        // Perform a constant-time hash comparison even when the clinic is unknown.
        verifyHoldTokenHash(input.manageToken, null);
        throw new PublicResourceNotFoundError('Appointment not found.');
      }

      const tokenHash = hashHoldToken(input.manageToken);
      const appointment = await prisma.appointment.findFirst({
        where: {
          clinicId: clinic.id,
          manageTokenHash: tokenHash,
        },
        select: MANAGED_APPT_SELECT,
      });

      const tokenValid = verifyHoldTokenHash(
        input.manageToken,
        appointment?.manageTokenHash ?? null,
      );
      if (
        !appointment ||
        !tokenValid ||
        isManageTokenExpired(appointment.manageTokenExpiresAt, now()) ||
        !isManageableStatus(appointment.status)
      ) {
        throw new PublicResourceNotFoundError('Appointment not found.');
      }

      return {
        appointment: toManagedBookingDetails(clinic, appointment, appointment.status),
      };
    },
  };
}
