import type { PublicClinicDetail, PublicClinicSummary } from '@clivora/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { filterBookableClinicData } from './public-catalog.helpers';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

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

const BOOKABLE_DOCTOR_WHERE = {
  isActive: true,
  user: { isActive: true },
  doctorBranches: { some: { branch: { isActive: true } } },
  doctorServices: { some: { service: { isActive: true } } },
  availabilityRules: { some: { branch: { isActive: true } } },
} satisfies Prisma.DoctorWhereInput;

/**
 * Public read-only clinic catalog.
 * Clinic has no `isActive` column in the current schema; discoverability and counts
 * reflect only genuinely bookable doctors, their active branches, and compatible services.
 */
export function createPublicCatalogService({ prisma }: PublicCatalogServiceDependencies) {
  return {
    async listPublicClinics(): Promise<PublicClinicSummary[]> {
      const clinics = await prisma.clinic.findMany({
        where: { doctors: { some: BOOKABLE_DOCTOR_WHERE } },
        orderBy: [{ name: 'asc' }, { slug: 'asc' }],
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

      const summaries: PublicClinicSummary[] = [];
      for (const clinic of clinics) {
        const bookable = filterBookableClinicData({
          branches: clinic.branches,
          services: clinic.services,
          doctors: clinic.doctors,
        });
        if (bookable.doctors.length === 0) continue;

        summaries.push({
          name: clinic.name,
          slug: clinic.slug,
          timezone: clinic.timezone,
          paymentMode: clinic.paymentMode,
          isDemo: clinic.isDemo,
          branchCount: bookable.branches.length,
          doctorCount: bookable.doctors.length,
          serviceCount: bookable.services.length,
        });
      }

      return summaries;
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
      if (!clinic) {
        throw new PublicResourceNotFoundError('Clinic not found.');
      }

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
