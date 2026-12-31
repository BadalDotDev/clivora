import type { PublicClinicListQuery } from '@clivora/shared';
import type { Prisma } from '../../generated/prisma/client';

export const BOOKABLE_DOCTOR_WHERE = {
  isActive: true,
  user: { isActive: true },
  doctorBranches: { some: { branch: { isActive: true } } },
  doctorServices: { some: { service: { isActive: true } } },
  availabilityRules: { some: { branch: { isActive: true } } },
} satisfies Prisma.DoctorWhereInput;

export function buildPublicClinicWhere(query: PublicClinicListQuery): Prisma.ClinicWhereInput {
  const base: Prisma.ClinicWhereInput = { doctors: { some: BOOKABLE_DOCTOR_WHERE } };
  const city = query.city?.trim();
  const needle = query.search?.trim();
  if (!city && !needle) return base;

  const and: Prisma.ClinicWhereInput[] = [base];
  if (city) {
    and.push({
      branches: { some: { isActive: true, city: { equals: city, mode: 'insensitive' } } },
    });
  }
  if (needle) {
    and.push({
      OR: [
        { name: { contains: needle, mode: 'insensitive' } },
        { slug: { contains: needle, mode: 'insensitive' } },
        { branches: { some: { isActive: true, name: { contains: needle, mode: 'insensitive' } } } },
        { branches: { some: { isActive: true, city: { contains: needle, mode: 'insensitive' } } } },
        { services: { some: { isActive: true, name: { contains: needle, mode: 'insensitive' } } } },
        {
          doctors: {
            some: {
              ...BOOKABLE_DOCTOR_WHERE,
              specialty: { contains: needle, mode: 'insensitive' },
            },
          },
        },
      ],
    });
  }
  return { AND: and };
}
