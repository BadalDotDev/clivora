import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createPublicCatalogService } from './public-catalog.service';

const branchId = '110e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';

const m = {
  clinicFindMany: vi.fn(),
  branchFindMany: vi.fn(),
};

const prisma = {
  clinic: { findMany: m.clinicFindMany },
  branch: { findMany: m.branchFindMany },
} as unknown as PrismaClient;

function makeClinic(index: number, city: string, name: string) {
  return {
    name,
    slug: `clinic-${index}`,
    timezone: 'Asia/Kolkata',
    paymentMode: 'pay_at_clinic' as const,
    isDemo: true,
    branches: [{ id: branchId, name: 'Main', address: '1 Road', city, phone: null }],
    services: [
      { id: serviceId, name: 'General', category: null, allowedVisitTypes: ['virtual'] as const },
    ],
    doctors: [
      {
        id: doctorId,
        specialty: 'Dermatology',
        bio: null,
        photoUrl: null,
        yearsExperience: 5,
        languages: ['English'],
        slotMinutes: 30,
        bufferMinutes: 0,
        user: { name: 'Dr. Test' },
        doctorBranches: [{ branchId }],
        doctorServices: [
          {
            serviceId,
            pricePaise: 50000,
            visitTypes: ['virtual'] as const,
            service: { allowedVisitTypes: ['virtual'] as const },
          },
        ],
        availabilityRules: [{ branchId }],
      },
    ],
  };
}

beforeEach(() => vi.clearAllMocks());

describe('public catalog filtering beyond 100 clinics', () => {
  it('applies Prisma search/city predicates before take and flags truncation with full cities', async () => {
    const service = createPublicCatalogService({ prisma });

    // Filtered query for clinic #105 passes predicates in `where` before `take: 101`.
    m.clinicFindMany.mockResolvedValueOnce([makeClinic(105, 'Surat', 'Zebra Skin Clinic')]);
    const filtered = await service.searchPublicClinics({ search: 'zebra', city: 'Surat' });

    expect(m.clinicFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 101,
        where: expect.objectContaining({ AND: expect.any(Array) }),
      }),
    );
    expect(filtered.clinics.map((c) => c.slug)).toEqual(['clinic-105']);
    expect(filtered.truncated).toBeUndefined();

    // When >100 clinics match, marks `truncated: true` and loads complete distinct cities.
    const rows = Array.from({ length: 101 }, (_, i) => makeClinic(i, 'Mumbai', `Clinic ${i}`));
    m.clinicFindMany.mockResolvedValueOnce(rows);
    m.branchFindMany.mockResolvedValueOnce([{ city: 'Mumbai' }, { city: 'Surat' }]);
    const capped = await service.searchPublicClinics();

    expect(capped.clinics).toHaveLength(100);
    expect(capped.truncated).toBe(true);
    expect(capped.cities).toEqual(['Mumbai', 'Surat']);
  });
});
