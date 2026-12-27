import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBookingManageService } from './booking-manage.service';
import { hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const validToken = 'a1b2c3d4'.repeat(8);
const otherToken = 'f0e1d2c3'.repeat(8);
const validHash = hashHoldToken(validToken);
const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
const fixedNow = new Date('2026-06-20T00:00:00.000Z');
const validExpiresAt = new Date('2026-07-15T04:30:00.000Z');

const clinicRow = {
  id: clinicId,
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  isDemo: true,
};

function makeAppointment(overrides: Record<string, unknown> = {}) {
  return {
    id: appointmentId,
    status: 'confirmed',
    paymentStatus: 'paid',
    paymentMode: 'online_test',
    pricePaise: 50000,
    visitType: 'virtual',
    startsAt: new Date('2026-06-15T04:00:00.000Z'),
    endsAt: new Date('2026-06-15T04:30:00.000Z'),
    manageTokenHash: validHash,
    manageTokenExpiresAt: validExpiresAt,
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: '+91 80 1234' },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: { specialty: 'General Medicine', slotMinutes: 30, user: { name: 'Dr. Asha' } },
    ...overrides,
  };
}

function makePrisma() {
  return {
    clinic: { findUnique: vi.fn() },
    appointment: { findFirst: vi.fn() },
  };
}

let prisma: ReturnType<typeof makePrisma>;

beforeEach(() => {
  prisma = makePrisma();
  prisma.clinic.findUnique.mockResolvedValue(clinicRow);
  prisma.appointment.findFirst.mockResolvedValue(makeAppointment());
});

describe('createBookingManageService', () => {
  it('returns safe appointment details using clinic-scoped hashed token lookup', async () => {
    const service = createBookingManageService({ prisma: prisma as never, now: () => fixedNow });
    const result = await service.lookupBookingByManageToken({
      clinicSlug: 'sunrise-health',
      manageToken: validToken,
    });

    expect(prisma.clinic.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: 'sunrise-health' } }),
    );
    expect(prisma.appointment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clinicId, manageTokenHash: validHash },
      }),
    );
    expect(result).toEqual({
      appointment: {
        bookingReference: '770E8400',
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentMode: 'online_test',
        pricePaise: 50000,
        currency: 'INR',
        visitType: 'virtual',
        startsAt: '2026-06-15T04:00:00.000Z',
        endsAt: '2026-06-15T04:30:00.000Z',
        clinic: {
          name: 'Sunrise Health',
          slug: 'sunrise-health',
          timezone: 'Asia/Kolkata',
          cancellationHours: 24,
          isDemo: true,
        },
        branch: {
          name: 'Main Branch',
          address: '12 MG Road',
          city: 'Bengaluru',
          phone: '+91 80 1234',
        },
        service: { name: 'General Consultation', category: 'Primary Care' },
        doctor: { name: 'Dr. Asha', specialty: 'General Medicine', slotMinutes: 30 },
      },
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(validToken);
    expect(serialized).not.toContain(validHash);
    expect(serialized).not.toContain(clinicId);
    expect(serialized).not.toContain(appointmentId);
  });

  it('supports cancelled, completed, and no_show appointment statuses', async () => {
    const service = createBookingManageService({ prisma: prisma as never, now: () => fixedNow });
    for (const status of ['cancelled', 'completed', 'no_show'] as const) {
      prisma.appointment.findFirst.mockResolvedValueOnce(makeAppointment({ status }));
      const result = await service.lookupBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken: validToken,
      });
      expect(result.appointment.status).toBe(status);
    }
  });

  it('returns identical not-found error for unknown clinic, wrong token, cross-clinic lookup, and held/expired rows', async () => {
    const service = createBookingManageService({ prisma: prisma as never, now: () => fixedNow });

    prisma.clinic.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.lookupBookingByManageToken({ clinicSlug: 'missing-clinic', manageToken: validToken }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(prisma.appointment.findFirst).not.toHaveBeenCalled();

    prisma.appointment.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.lookupBookingByManageToken({ clinicSlug: 'sunrise-health', manageToken: otherToken }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    prisma.appointment.findFirst.mockResolvedValueOnce(
      makeAppointment({ manageTokenHash: hashHoldToken(otherToken) }),
    );
    await expect(
      service.lookupBookingByManageToken({ clinicSlug: 'sunrise-health', manageToken: validToken }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    for (const status of ['held', 'expired'] as const) {
      prisma.appointment.findFirst.mockResolvedValueOnce(makeAppointment({ status }));
      await expect(
        service.lookupBookingByManageToken({
          clinicSlug: 'sunrise-health',
          manageToken: validToken,
        }),
      ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    }
  });
});
