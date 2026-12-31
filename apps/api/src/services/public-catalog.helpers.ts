import type {
  PaymentMode,
  PublicBranch,
  PublicClinicListQuery,
  PublicClinicListResponse,
  PublicClinicSummary,
  PublicDoctor,
  PublicService,
  VisitType,
} from '@clivora/shared';

export type CatalogDoctorCandidate = {
  id: string;
  specialty: string;
  bio: string | null;
  photoUrl: string | null;
  yearsExperience: number;
  languages: string[];
  slotMinutes: number;
  bufferMinutes: number;
  user: { name: string | null };
  doctorBranches: Array<{ branchId: string }>;
  doctorServices: Array<{
    serviceId: string;
    pricePaise: number;
    visitTypes: VisitType[];
    service: { allowedVisitTypes: VisitType[] };
  }>;
  availabilityRules: Array<{ branchId: string }>;
};

export type FilteredBookableClinicData = {
  branches: PublicBranch[];
  services: PublicService[];
  doctors: PublicDoctor[];
};

/**
 * Shared bookability filter used by both clinic discovery and clinic detail endpoints.
 * Assumes incoming branches, services, and doctors already satisfy `isActive: true`
 * (and `user.isActive: true` for doctors).
 */
export function filterBookableClinicData(input: {
  branches: readonly PublicBranch[];
  services: readonly PublicService[];
  doctors: readonly CatalogDoctorCandidate[];
}): FilteredBookableClinicData {
  const activeBranchIds = new Set(input.branches.map((branch) => branch.id));
  const activeServiceIds = new Set(input.services.map((service) => service.id));
  const referencedBranchIds = new Set<string>();
  const referencedServiceIds = new Set<string>();
  const bookableDoctors: PublicDoctor[] = [];

  for (const doctor of input.doctors) {
    const branchIds = doctor.doctorBranches
      .map((row) => row.branchId)
      .filter((branchId) => activeBranchIds.has(branchId));
    if (branchIds.length === 0) continue;

    const assignedBranchSet = new Set(branchIds);
    const hasAvailabilityRule = doctor.availabilityRules.some((rule) =>
      assignedBranchSet.has(rule.branchId),
    );
    if (!hasAvailabilityRule) continue;

    const services = doctor.doctorServices
      .filter((offer) => activeServiceIds.has(offer.serviceId))
      .map((offer) => ({
        serviceId: offer.serviceId,
        pricePaise: offer.pricePaise,
        visitTypes: offer.visitTypes.filter((visitType) =>
          offer.service.allowedVisitTypes.includes(visitType),
        ),
      }))
      .filter((offer) => offer.visitTypes.length > 0);
    if (services.length === 0) continue;

    for (const branchId of branchIds) referencedBranchIds.add(branchId);
    for (const offer of services) referencedServiceIds.add(offer.serviceId);

    bookableDoctors.push({
      id: doctor.id,
      name: doctor.user.name,
      specialty: doctor.specialty,
      bio: doctor.bio,
      photoUrl: doctor.photoUrl,
      yearsExperience: doctor.yearsExperience,
      languages: doctor.languages,
      slotMinutes: doctor.slotMinutes,
      bufferMinutes: doctor.bufferMinutes,
      branchIds,
      services,
    });
  }

  return {
    branches: input.branches.filter((branch) => referencedBranchIds.has(branch.id)),
    services: input.services.filter((service) => referencedServiceIds.has(service.id)),
    doctors: bookableDoctors,
  };
}

export type PublicClinicSummarySource = {
  name: string;
  slug: string;
  timezone: string;
  paymentMode: PaymentMode;
  isDemo: boolean;
  branches: PublicBranch[];
  services: PublicService[];
  doctors: CatalogDoctorCandidate[];
};

export function buildFilteredClinicList(
  clinics: readonly PublicClinicSummarySource[],
  query: PublicClinicListQuery,
): PublicClinicListResponse {
  const allCities = new Set<string>();
  const needle = query.search?.trim().toLowerCase() ?? '';
  const cityFilter = query.city?.trim().toLowerCase() ?? '';
  const summaries: PublicClinicSummary[] = [];

  for (const clinic of clinics) {
    const bookable = filterBookableClinicData(clinic);
    if (bookable.doctors.length === 0) continue;

    const clinicCities = Array.from(
      new Set(bookable.branches.map((branch) => branch.city.trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    for (const city of clinicCities) allCities.add(city);

    if (cityFilter && !clinicCities.some((city) => city.toLowerCase() === cityFilter)) continue;

    if (needle) {
      const haystacks = [
        clinic.name,
        clinic.slug,
        ...clinicCities,
        ...bookable.branches.map((b) => b.name),
        ...bookable.services.map((s) => s.name),
        ...bookable.doctors.map((d) => d.specialty),
      ];
      if (!haystacks.some((value) => value.toLowerCase().includes(needle))) continue;
    }

    summaries.push({
      name: clinic.name,
      slug: clinic.slug,
      timezone: clinic.timezone,
      paymentMode: clinic.paymentMode,
      isDemo: clinic.isDemo,
      cities: clinicCities,
      branchCount: bookable.branches.length,
      doctorCount: bookable.doctors.length,
      serviceCount: bookable.services.length,
    });
  }

  return {
    clinics: summaries,
    cities: Array.from(allCities).sort((a, b) => a.localeCompare(b)),
  };
}
