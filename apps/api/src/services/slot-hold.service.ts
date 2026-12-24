import {
  generateAvailableSlots,
  HOLD_DURATION_MINUTES,
  type CreatePublicHoldInput,
  type PublicHoldWithTokenResponse,
  type PublicSlotsQuery,
  type PublicSlotsResponse,
  type ReleasePublicHoldResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { HoldNotReleasableError, releaseTemporaryHoldRecord } from './hold-release.service';
import { generateHoldToken, hashHoldToken } from './hold-token';
import {
  expireStaleHolds,
  HOLD_SELECT,
  isExclusionViolationError,
  loadDoctorServiceOffer,
  loadSlotGenerationData,
  lockClinicAndDoctorForHold,
  PublicResourceNotFoundError,
  serializeHold,
  SlotUnavailableError,
  validateDoctorBranchAccess,
} from './slot-hold.helpers';

export { HoldNotReleasableError, PublicResourceNotFoundError, SlotUnavailableError };

type SlotHoldServiceDependencies = {
  prisma: PrismaClient;
  now?: () => Date;
};

export function createSlotHoldService({
  prisma,
  now = () => new Date(),
}: SlotHoldServiceDependencies) {
  return {
    async listPublicSlots(query: PublicSlotsQuery): Promise<PublicSlotsResponse> {
      const currentTime = now();
      const clinic = await prisma.clinic.findUnique({
        where: { slug: query.clinicSlug },
        select: { id: true, timezone: true, minNoticeHours: true },
      });
      if (!clinic) throw new PublicResourceNotFoundError('Clinic not found.');

      const doctor = await prisma.doctor.findUnique({
        where: { id_clinicId: { id: query.doctorId, clinicId: clinic.id } },
        select: {
          id: true,
          isActive: true,
          slotMinutes: true,
          bufferMinutes: true,
          user: { select: { isActive: true } },
        },
      });
      if (!doctor || !doctor.isActive || !doctor.user.isActive) {
        throw new PublicResourceNotFoundError('Doctor is unavailable.');
      }

      await validateDoctorBranchAccess(prisma, clinic.id, doctor.id, query.branchId);
      if (query.serviceId) {
        await loadDoctorServiceOffer(
          prisma,
          clinic.id,
          doctor.id,
          query.serviceId,
          query.visitType,
        );
      }

      const data = await loadSlotGenerationData(
        prisma,
        clinic.id,
        doctor.id,
        query.branchId,
        currentTime,
      );

      const slots = generateAvailableSlots({
        timezone: clinic.timezone,
        now: currentTime,
        branchId: query.branchId,
        slotMinutes: doctor.slotMinutes,
        bufferMinutes: doctor.bufferMinutes,
        minNoticeHours: clinic.minNoticeHours,
        availabilityRules: data.availabilityRules,
        timeOffs: data.timeOffs,
        appointments: data.appointments,
      });

      return {
        clinicTimezone: clinic.timezone,
        slotMinutes: doctor.slotMinutes,
        bufferMinutes: doctor.bufferMinutes,
        slots,
      };
    },

    async createTemporaryHold(input: CreatePublicHoldInput): Promise<PublicHoldWithTokenResponse> {
      const requestedStartsAt = new Date(input.startsAt);
      const requestedIso = requestedStartsAt.toISOString();

      try {
        return await prisma.$transaction(async (tx) => {
          const { clinic, doctor } = await lockClinicAndDoctorForHold(
            tx,
            input.clinicSlug,
            input.doctorId,
          );
          // Read timestamp after acquiring clinic/doctor locks so expiry, slot check,
          // and holdExpiresAt all share the same post-lock instant.
          const currentTime = now();

          await validateDoctorBranchAccess(tx, clinic.id, doctor.id, input.branchId);
          const { pricePaise } = await loadDoctorServiceOffer(
            tx,
            clinic.id,
            doctor.id,
            input.serviceId,
            input.visitType,
          );

          await expireStaleHolds(tx, clinic.id, doctor.id, currentTime);

          const data = await loadSlotGenerationData(
            tx,
            clinic.id,
            doctor.id,
            input.branchId,
            currentTime,
          );

          const available = generateAvailableSlots({
            timezone: clinic.timezone,
            now: currentTime,
            branchId: input.branchId,
            slotMinutes: doctor.slot_minutes,
            bufferMinutes: doctor.buffer_minutes,
            minNoticeHours: clinic.min_notice_hours,
            availabilityRules: data.availabilityRules,
            timeOffs: data.timeOffs,
            appointments: data.appointments,
          });

          if (!available.some((slot) => slot.startsAt === requestedIso)) {
            throw new SlotUnavailableError();
          }

          const endsAt = new Date(requestedStartsAt.getTime() + doctor.slot_minutes * 60_000);
          const holdExpiresAt = new Date(currentTime.getTime() + HOLD_DURATION_MINUTES * 60_000);
          const holdToken = generateHoldToken();
          const holdTokenHash = hashHoldToken(holdToken);

          const created = await tx.appointment.create({
            data: {
              clinicId: clinic.id,
              branchId: input.branchId,
              doctorId: doctor.id,
              serviceId: input.serviceId,
              patientId: null,
              startsAt: requestedStartsAt,
              endsAt,
              visitType: input.visitType,
              status: 'held',
              pricePaise,
              paymentMode: clinic.payment_mode,
              paymentStatus: 'pending',
              holdExpiresAt,
              holdTokenHash,
            },
            select: HOLD_SELECT,
          });

          return { hold: serializeHold(created, holdExpiresAt), holdToken };
        });
      } catch (error) {
        if (isExclusionViolationError(error)) {
          throw new SlotUnavailableError();
        }
        throw error;
      }
    },

    releaseTemporaryHold(holdId: string, holdToken: string): Promise<ReleasePublicHoldResponse> {
      return releaseTemporaryHoldRecord({ prisma, holdId, holdToken, now });
    },
  };
}
