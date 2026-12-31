import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createPublicCatalogService } from './public-catalog.service';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';
const doctorA = '330e8400-e29b-41d4-a716-446655440000';
const doctorB = '440e8400-e29b-41d4-a716-446655440000';
const serviceA = 'aa0e8400-e29b-41d4-a716-446655440000';
const serviceB = 'bb0e8400-e29b-41d4-a716-446655440000';

const m = {
  clinicFindMany: vi.fn(),
  clinicFindUnique: vi.fn(),
  branchFindMany: vi.fn(),
  serviceFindMany: vi.fn(),
  doctorFindMany: vi.fn(),
};

const prisma = {
  clinic: { findMany: m.clinicFindMany, findUnique: m.clinicFindUnique },
  branch: { findMany: m.branchFindMany },
  service: { findMany: m.serviceFindMany },
  doctor: { findMany: m.doctorFindMany },
} as unknown as PrismaClient;

const activeBranches = [
  { id: branchA, name: 'Main Branch', address: '12 MG Road', city: 'BLR', phone: null },
  { id: branchB, name: 'Unassigned Branch', address: '99 Indiranagar', city: 'BLR', phone: null },
];
const activeServices = [
  { id: serviceA, name: 'Consult', category: 'General', allowedVisitTypes: ['in_clinic'] },
  { id: serviceB, name: 'Tele-only', category: 'General', allowedVisitTypes: ['virtual'] },
];
const incompatibleOffer = {
  serviceId: serviceB,
  pricePaise: 80000,
  visitTypes: ['in_clinic'],
  service: { allowedVisitTypes: ['virtual'] },
};
const bookableDoctor = {
  id: doctorA,
  specialty: 'General Medicine',
  bio: 'Demo doctor',
  photoUrl: null,
  yearsExperience: 6,
  languages: ['English'],
  slotMinutes: 30,
  bufferMinutes: 10,
  user: { name: 'Dr. Asha Rao' },
  doctorBranches: [{ branchId: branchA }],
  doctorServices: [
    {
      serviceId: serviceA,
      pricePaise: 50000,
      visitTypes: ['in_clinic', 'virtual'],
      service: { allowedVisitTypes: ['in_clinic'] },
    },
    incompatibleOffer,
  ],
  availabilityRules: [{ branchId: branchA }],
};
const clinicRow = {
  id: clinicId,
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'online_test',
  isDemo: true,
};

beforeEach(() => vi.clearAllMocks());

describe('createPublicCatalogService', () => {
  it('excludes clinics without genuinely bookable doctors and counts only bookable items', async () => {
    m.clinicFindMany.mockResolvedValueOnce([
      {
        ...clinicRow,
        name: 'Unbookable Clinic',
        slug: 'unbookable',
        branches: activeBranches,
        services: activeServices,
        doctors: [{ ...bookableDoctor, id: doctorB, doctorServices: [incompatibleOffer] }],
      },
      {
        ...clinicRow,
        branches: activeBranches,
        services: activeServices,
        doctors: [bookableDoctor, { ...bookableDoctor, id: doctorB, availabilityRules: [] }],
      },
    ]);

    const service = createPublicCatalogService({ prisma });
    const clinics = await service.listPublicClinics();

    expect(m.clinicFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          doctors: { some: expect.objectContaining({ isActive: true, user: { isActive: true } }) },
        },
      }),
    );
    expect(clinics).toEqual([
      {
        name: 'Sunrise Health',
        slug: 'sunrise-health',
        timezone: 'Asia/Kolkata',
        paymentMode: 'online_test',
        isDemo: true,
        cities: ['BLR'],
        branchCount: 1,
        doctorCount: 1,
        serviceCount: 1,
      },
    ]);
    expect(clinics[0]).not.toHaveProperty('id');
  });

  it('filters clinics by search text and city via searchPublicClinics', async () => {
    m.clinicFindMany.mockResolvedValueOnce([
      {
        ...clinicRow,
        name: 'Harborview Clinic',
        slug: 'harborview-clinic',
        branches: [{ ...activeBranches[0], city: 'Mumbai' }],
        services: [activeServices[0]],
        doctors: [bookableDoctor],
      },
      {
        ...clinicRow,
        name: 'Alder Medical',
        slug: 'alder-medical',
        branches: [{ ...activeBranches[0], city: 'Bengaluru' }],
        services: [activeServices[0]],
        doctors: [bookableDoctor],
      },
    ]);

    const service = createPublicCatalogService({ prisma });
    const filtered = await service.searchPublicClinics({ search: 'harbor', city: 'mumbai' });

    expect(filtered.cities).toEqual(['Bengaluru', 'Mumbai']);
    expect(filtered.clinics.map((c) => c.slug)).toEqual(['harborview-clinic']);
  });

  it('filters clinic details to referenced branches/services and excludes unbookable doctors', async () => {
    m.clinicFindUnique.mockResolvedValueOnce(clinicRow);
    m.branchFindMany.mockResolvedValueOnce(activeBranches);
    m.serviceFindMany.mockResolvedValueOnce(activeServices);
    m.doctorFindMany.mockResolvedValueOnce([
      bookableDoctor,
      { ...bookableDoctor, id: doctorB, doctorBranches: [] },
      { ...bookableDoctor, id: '550e8400-e29b-41d4-a716-446655440000', availabilityRules: [] },
      { ...bookableDoctor, id: '770e8400-e29b-41d4-a716-446655440000', doctorServices: [] },
    ]);

    const service = createPublicCatalogService({ prisma });
    const detail = await service.getPublicClinicBySlug('sunrise-health');

    expect(m.doctorFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ clinicId, isActive: true, user: { isActive: true } }),
      }),
    );
    expect(detail).not.toHaveProperty('id');
    expect(detail.branches.map((b) => b.id)).toEqual([branchA]);
    expect(detail.services.map((s) => s.id)).toEqual([serviceA]);
    expect(detail.doctors.map((d) => d.id)).toEqual([doctorA]);
    expect(detail.doctors[0]?.services).toEqual([
      { serviceId: serviceA, pricePaise: 50000, visitTypes: ['in_clinic'] },
    ]);
    expect(detail.doctors[0]).not.toHaveProperty('email');
  });

  it('returns empty arrays for valid slugs with no bookable offerings and 404 for missing slugs', async () => {
    m.clinicFindUnique.mockResolvedValueOnce({ ...clinicRow, slug: 'empty-clinic' });
    m.branchFindMany.mockResolvedValueOnce(activeBranches);
    m.serviceFindMany.mockResolvedValueOnce(activeServices);
    m.doctorFindMany.mockResolvedValueOnce([]);

    const service = createPublicCatalogService({ prisma });
    const emptyDetail = await service.getPublicClinicBySlug('empty-clinic');
    expect(emptyDetail).toMatchObject({ branches: [], services: [], doctors: [] });

    m.clinicFindUnique.mockResolvedValueOnce(null);
    await expect(service.getPublicClinicBySlug('missing-clinic')).rejects.toBeInstanceOf(
      PublicResourceNotFoundError,
    );
  });
});
