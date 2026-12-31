'use client';

import { clinicSlugSchema, publicSlotsQuerySchema, type PublicSlotsQuery } from '@clivora/shared';
import { useQuery } from '@tanstack/react-query';
import { bookingKeys, type PublicSlotsKeyParams } from '../queries/booking-keys';
import {
  getPublicClinicBySlug,
  listPublicClinics,
  listPublicSlots,
} from '../services/booking.service';

const DISABLED_CLINIC_KEY = ['public', 'booking', 'clinic', null] as const;
const DISABLED_SLOTS_KEY = ['public', 'booking', 'slots', null] as const;

function toSlotsQueryCandidate(params: PublicSlotsKeyParams | null | undefined) {
  if (!params) {
    return null;
  }

  return {
    clinicSlug: params.clinicSlug,
    branchId: params.branchId,
    doctorId: params.doctorId,
    ...(params.serviceId ? { serviceId: params.serviceId } : {}),
    ...(params.visitType ? { visitType: params.visitType } : {}),
  };
}

export function usePublicClinicsQuery(params?: { search?: string; city?: string }) {
  const hasFilter = Boolean(params?.search?.trim() || params?.city?.trim());
  return useQuery({
    queryKey: bookingKeys.clinics(params),
    queryFn: ({ signal }) =>
      hasFilter ? listPublicClinics(params, signal) : listPublicClinics(signal),
  });
}

export function usePublicClinicQuery(clinicSlug: string | null | undefined) {
  const parsed = clinicSlugSchema.safeParse(clinicSlug);
  const validSlug = parsed.success ? parsed.data : null;

  return useQuery({
    queryKey: validSlug ? bookingKeys.clinic(validSlug) : DISABLED_CLINIC_KEY,
    queryFn: ({ signal }) => {
      if (!validSlug) {
        throw new Error('Clinic slug is required.');
      }

      return getPublicClinicBySlug(validSlug, signal);
    },
    enabled: validSlug !== null,
  });
}

export function usePublicSlotsQuery(params: PublicSlotsKeyParams | null | undefined) {
  const parsed = publicSlotsQuerySchema.safeParse(toSlotsQueryCandidate(params));
  const validQuery: PublicSlotsQuery | null = parsed.success ? parsed.data : null;

  return useQuery({
    queryKey: validQuery ? bookingKeys.slots(validQuery) : DISABLED_SLOTS_KEY,
    queryFn: ({ signal }) => {
      if (!validQuery) {
        throw new Error('Valid slot query parameters are required.');
      }

      return listPublicSlots(validQuery, signal);
    },
    enabled: validQuery !== null,
  });
}
