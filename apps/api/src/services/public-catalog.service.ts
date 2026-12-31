import type {
  PublicClinicDetail,
  PublicClinicListQuery,
  PublicClinicListResponse,
  PublicClinicSummary,
} from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { buildFilteredClinicList, filterBookableClinicData } from './public-catalog.helpers';
import { BOOKABLE_DOCTOR_WHERE, buildPublicClinicWhere } from './public-catalog.query';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const PUBLIC_CLINIC_LIMIT = 100;

type PublicCatalogServiceDependencies = {
  prisma: PrismaClient;
};

const ACTIVE_BRANCH_SELECT = {
  id: true,
  name: true,
  address: true,
  city: true,
  phone: true,
} satisfies Prisma.BranchSelect;

const ACTIVE_SERVICE_SELECT = {
  id: true,
  name: true,
  category: true,
  allowedVisitTypes: true,
} satisfies Prisma.ServiceSelect;

const CANDIDATE_DOCTOR_SELECT = {
  id: true,
  specialty: true,
  bio: true,
  photoUrl: true,
  yearsExperience: true,
  languages: true,
  slotMinutes: true,
  bufferMinutes: true,
  user: { select: { name: true } },
  doctorBranches: {
    where: { branch: { isActive: true } },
    orderBy: [{ branchId: 'asc' }],
    select: { branchId: true },
  },
  doctorServices: {
    where: { service: { isActive: true } },
    orderBy: [{ serviceId: 'asc' }],
    select: {
      serviceId: true,
      pricePaise: true,
      visitTypes: true,
      service: { select: { allowedVisitTypes: true } },
    },
  },
  availabilityRules: {
    where: { branch: { isActive: true } },
    select: { branchId: true },
  },
} satisfies Prisma.DoctorSelect;

/**
 * Public read-only clinic catalog with database-level search and city filtering.
 * Filtering runs before the result limit so matching clinics beyond the first 100
 * are never silently skipped, and `truncated: true` is returned when >100 match.
 */
export function createPublicCatalogService({ prisma }: PublicCatalogServiceDependencies) {
  return {
    async searchPublicClinics(
      query: PublicClinicListQuery = {},
    ): Promise<PublicClinicListResponse> {
      const clinics = await prisma.clinic.findMany({
        where: buildPublicClinicWhere(query),
        orderBy: [{ name: 'asc' }, { slug: 'asc' }],
        take: PUBLIC_CLINIC_LIMIT + 1,
        select: {
          name: true,
          slug: true,
          timezone: true,
          paymentMode: true,
          isDemo: true,
          branches: { where: { isActive: true }, select: ACTIVE_BRANCH_SELECT },
          services: { where: { isActive: true }, select: ACTIVE_SERVICE_SELECT },
          doctors: { where: BOOKABLE_DOCTOR_WHERE, select: CANDIDATE_DOCTOR_SELECT },
        },
      });

      const truncated = clinics.length > PUBLIC_CLINIC_LIMIT;
      const sliced = truncated ? clinics.slice(0, PUBLIC_CLINIC_LIMIT) : clinics;
      const result = buildFilteredClinicList(sliced, query);
      if (!truncated) return result;

      const cityRows = await prisma.branch.findMany({
        where: { isActive: true, clinic: { doctors: { some: BOOKABLE_DOCTOR_WHERE } } },
        distinct: ['city'],
        select: { city: true },
      });
      const allCities = Array.from(
        new Set([...result.cities, ...cityRows.map((row) => row.city.trim()).filter(Boolean)]),
      ).sort((a, b) => a.localeCompare(b));
      return { ...result, cities: allCities, truncated: true };
    },

    async listPublicClinics(): Promise<PublicClinicSummary[]> {
      return (await this.searchPublicClinics()).clinics;
    },

    async getPublicClinicBySlug(slug: string): Promise<PublicClinicDetail> {
      const clinic = await prisma.clinic.findUnique({
        where: { slug },
        select: {
          id: true,
          name: true,
          slug: true,
          timezone: true,
          cancellationHours: true,
          minNoticeHours: true,
          paymentMode: true,
          isDemo: true,
        },
      });
      if (!clinic) throw new PublicResourceNotFoundError('Clinic not found.');

      const [branches, services, doctors] = await Promise.all([
        prisma.branch.findMany({
          where: { clinicId: clinic.id, isActive: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: ACTIVE_BRANCH_SELECT,
        }),
        prisma.service.findMany({
          where: { clinicId: clinic.id, isActive: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: ACTIVE_SERVICE_SELECT,
        }),
        prisma.doctor.findMany({
          where: { clinicId: clinic.id, ...BOOKABLE_DOCTOR_WHERE },
          orderBy: [{ user: { name: 'asc' } }, { specialty: 'asc' }, { id: 'asc' }],
          select: CANDIDATE_DOCTOR_SELECT,
        }),
      ]);

      const bookable = filterBookableClinicData({ branches, services, doctors });
      return {
        name: clinic.name,
        slug: clinic.slug,
        timezone: clinic.timezone,
        cancellationHours: clinic.cancellationHours,
        minNoticeHours: clinic.minNoticeHours,
        paymentMode: clinic.paymentMode,
        isDemo: clinic.isDemo,
        branches: bookable.branches,
        services: bookable.services,
        doctors: bookable.doctors,
      };
    },
  };
}
