import type {
  LookupManagedBookingInput,
  LookupManagedBookingResponse,
  ManageableAppointmentStatus,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { hashHoldToken, verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

type BookingManageServiceDependencies = {
  prisma: Pick<PrismaClient, 'clinic' | 'appointment'>;
  now?: () => Date;
};

const MANAGEABLE_STATUSES = new Set<string>(['confirmed', 'cancelled', 'completed', 'no_show']);

function isManageableStatus(status: string): status is ManageableAppointmentStatus {
  return MANAGEABLE_STATUSES.has(status);
}

/**
 * Looks up a finalized appointment strictly within the clinic resolved from `clinicSlug`,
 * verifying the private management token in constant time via the existing SHA-256 hash
 * helper. Returns identical 404 errors for unknown clinics, invalid/cross-clinic tokens,
 * and non-manageable statuses (`held`, `expired`).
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
        select: {
          id: true,
          name: true,
          slug: true,
          timezone: true,
          cancellationHours: true,
          isDemo: true,
        },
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
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          paymentMode: true,
          pricePaise: true,
          visitType: true,
          startsAt: true,
          endsAt: true,
          manageTokenHash: true,
          manageTokenExpiresAt: true,
          branch: {
            select: { name: true, address: true, city: true, phone: true },
          },
          service: {
            select: { name: true, category: true },
          },
          doctor: {
            select: {
              specialty: true,
              slotMinutes: true,
              user: { select: { name: true } },
            },
          },
        },
      });

      const tokenValid = verifyHoldTokenHash(
        input.manageToken,
        appointment?.manageTokenHash ?? null,
      );
      const tokenExpired =
        !appointment?.manageTokenExpiresAt || appointment.manageTokenExpiresAt <= now();
      if (!appointment || !tokenValid || tokenExpired || !isManageableStatus(appointment.status)) {
        throw new PublicResourceNotFoundError('Appointment not found.');
      }

      return {
        appointment: {
          bookingReference: appointment.id.slice(0, 8).toUpperCase(),
          status: appointment.status,
          paymentStatus: appointment.paymentStatus,
          paymentMode: appointment.paymentMode,
          pricePaise: appointment.pricePaise,
          currency: 'INR',
          visitType: appointment.visitType,
          startsAt: appointment.startsAt.toISOString(),
          endsAt: appointment.endsAt.toISOString(),
          clinic: {
            name: clinic.name,
            slug: clinic.slug,
            timezone: clinic.timezone,
            cancellationHours: clinic.cancellationHours,
            isDemo: clinic.isDemo,
          },
          branch: {
            name: appointment.branch.name,
            address: appointment.branch.address,
            city: appointment.branch.city,
            phone: appointment.branch.phone,
          },
          service: {
            name: appointment.service.name,
            category: appointment.service.category,
          },
          doctor: {
            name: appointment.doctor.user.name,
            specialty: appointment.doctor.specialty,
            slotMinutes: appointment.doctor.slotMinutes,
          },
        },
      };
    },
  };
}
