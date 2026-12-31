import type { VisitType } from '@clivora/shared';

export type PublicSlotsKeyParams = {
  clinicSlug: string;
  branchId: string;
  doctorId: string;
  serviceId?: string | null;
  visitType?: VisitType | null;
};

function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

/**
 * Stable, serializable TanStack Query keys for public guest booking data.
 * Never include hold/manage tokens, OTP codes, patient PII, emails, phones,
 * payment signatures, or secrets.
 */
export type PublicClinicsKeyParams = {
  search?: string;
  city?: string;
};

export const bookingKeys = {
  all: ['public', 'booking'] as const,
  clinics: (params?: PublicClinicsKeyParams) =>
    params?.search?.trim() || params?.city?.trim()
      ? ([
          ...bookingKeys.all,
          'clinics',
          { search: params.search?.trim() ?? '', city: params.city?.trim() ?? '' },
        ] as const)
      : ([...bookingKeys.all, 'clinics'] as const),
  clinic: (clinicSlug: string) =>
    [...bookingKeys.all, 'clinic', normalizeSlug(clinicSlug)] as const,
  slotsAll: (clinicSlug: string) =>
    [...bookingKeys.all, 'slots', normalizeSlug(clinicSlug)] as const,
  slots: (params: PublicSlotsKeyParams) =>
    [
      ...bookingKeys.slotsAll(params.clinicSlug),
      {
        branchId: params.branchId,
        doctorId: params.doctorId,
        serviceId: params.serviceId ?? null,
        visitType: params.visitType ?? null,
      },
    ] as const,
};
