import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingConfirmService } from './booking-confirm.service';
import { createBookingManageService } from './booking-manage.service';
import {
  computeManageTokenExpiresAt,
  generateHoldToken,
  hashHoldToken,
  MANAGE_TOKEN_TTL_DAYS,
} from './hold-token';
import {
  baseAppt,
  baseInput,
  makeVerifyService,
  mocks as verifyMocks,
  resetVerifyMocks,
} from './payment-verify.test-utils';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const patientId = '990e8400-e29b-41d4-a716-446655440000';
const appointmentEndsAt = new Date('2026-06-15T04:30:00.000Z');
const expectedExpiry = new Date('2026-07-15T04:30:00.000Z');
const confirmNow = new Date('2026-06-15T00:05:00.000Z');
const manageToken = 'b2c3d4e5'.repeat(8);
const manageTokenHash = hashHoldToken(manageToken);

function makeManageAppointment(overrides: Record<string, unknown> = {}) {
  return {
    id: holdId,
    status: 'confirmed',
    paymentStatus: 'paid',
    paymentMode: 'online_test',
    pricePaise: 50000,
    visitType: 'virtual',
    startsAt: new Date('2026-06-15T04:00:00.000Z'),
    endsAt: appointmentEndsAt,
    manageTokenHash,
    manageTokenExpiresAt: expectedExpiry,
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: '+91 80 1234' },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: { specialty: 'General Medicine', slotMinutes: 30, user: { name: 'Dr. Asha' } },
    ...overrides,
  };
}

beforeEach(() => {
  resetVerifyMocks();
});

function makeLookupPrisma(appointment: Record<string, unknown> | null) {
  return {
    clinic: {
      findUnique: vi.fn().mockResolvedValue({
        id: clinicId,
        name: 'Sunrise Health',
        slug: 'sunrise-health',
        timezone: 'Asia/Kolkata',
        cancellationHours: 24,
        isDemo: true,
      }),
    },
    appointment: { findFirst: vi.fn().mockResolvedValue(appointment) },
  };
}

function makeConfirmPrisma(
  confirmAppt: Record<string, unknown>,
  apptUpdateMany: ReturnType<typeof vi.fn>,
) {
  return {
    clinic: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: clinicId, name: 'Sunrise', timezone: 'Asia/Kolkata' }),
    },
    appointment: { findUnique: vi.fn().mockResolvedValue(confirmAppt), updateMany: apptUpdateMany },
    $transaction: vi.fn().mockImplementation(async (cb) =>
      cb({
        appointment: {
          findUnique: vi.fn().mockResolvedValue(confirmAppt),
          updateMany: apptUpdateMany,
        },
        patient: { upsert: vi.fn().mockResolvedValue({ id: patientId }) },
        auditLog: { create: vi.fn().mockResolvedValue({}) },
        $queryRaw: vi.fn().mockResolvedValue([{ id: clinicId }]),
      }),
    ),
  } as unknown as PrismaClient;
}

describe('computeManageTokenExpiresAt', () => {
  it('adds exactly 30 days to endsAt without mutating the input Date', () => {
    const endsAt = new Date(appointmentEndsAt.getTime());
    const originalMs = endsAt.getTime();
    const expiresAt = computeManageTokenExpiresAt(endsAt);

    expect(MANAGE_TOKEN_TTL_DAYS).toBe(30);
    expect(expiresAt.toISOString()).toBe(expectedExpiry.toISOString());
    expect(endsAt.getTime()).toBe(originalMs);
    expect(expiresAt).not.toBe(endsAt);
  });
});

describe('management token expiry on confirmation paths', () => {
  it('sets manageTokenExpiresAt to endsAt + 30 days on pay-at-clinic confirmation', async () => {
    const holdToken = generateHoldToken();
    const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };
    const apptUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const confirmAppt = {
      ...baseAppt,
      id: holdId,
      endsAt: appointmentEndsAt,
      paymentMode: 'pay_at_clinic' as const,
      holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
      holdTokenHash: hashHoldToken(holdToken),
    };
    const service = createBookingConfirmService({
      prisma: makeConfirmPrisma(confirmAppt, apptUpdateMany),
      emailService: { sendEmail: vi.fn().mockResolvedValue(undefined) },
      now: () => confirmNow,
    });
    const result = await service.confirmPayAtClinicBooking({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken,
      patient,
    });
    expect(apptUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          manageTokenHash: hashHoldToken(result.booking.manageToken),
          manageTokenExpiresAt: expectedExpiry,
        }),
      }),
    );
  });

  it('sets manageTokenExpiresAt to endsAt + 30 days on Razorpay payment verification', async () => {
    const result = await makeVerifyService().verifyAndConfirmPayment(baseInput);
    expect(verifyMocks.apptUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          manageTokenHash: hashHoldToken(result.booking.manageToken!),
          manageTokenExpiresAt: expectedExpiry,
        }),
      }),
    );
  });
});

describe('management token expiry on lookup', () => {
  it('allows confirmed, cancelled, completed, and no_show right before expiry without leaking expiry', async () => {
    const justBeforeExpiry = new Date(expectedExpiry.getTime() - 1);
    for (const status of ['confirmed', 'cancelled', 'completed', 'no_show'] as const) {
      const prisma = makeLookupPrisma(makeManageAppointment({ status }));
      const service = createBookingManageService({
        prisma: prisma as never,
        now: () => justBeforeExpiry,
      });
      const result = await service.lookupBookingByManageToken({
        clinicSlug: 'sunrise-health',
        manageToken,
      });
      expect(result.appointment.status).toBe(status);
      expect(prisma.appointment.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clinicId, manageTokenHash },
          select: expect.objectContaining({ manageTokenExpiresAt: true }),
        }),
      );
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain('manageTokenExpiresAt');
      expect(serialized).not.toContain(expectedExpiry.toISOString());
    }
  });

  it('rejects expired, boundary-expired, and missing expiry with identical not-found error', async () => {
    const cases = [
      { label: 'at exact boundary', expiry: expectedExpiry, currentTime: expectedExpiry },
      {
        label: 'past expiry',
        expiry: expectedExpiry,
        currentTime: new Date(expectedExpiry.getTime() + 1),
      },
      { label: 'missing expiry', expiry: null, currentTime: confirmNow },
    ];
    for (const { label, expiry, currentTime } of cases) {
      const prisma = makeLookupPrisma(makeManageAppointment({ manageTokenExpiresAt: expiry }));
      const service = createBookingManageService({
        prisma: prisma as never,
        now: () => currentTime,
      });
      await expect(
        service.lookupBookingByManageToken({ clinicSlug: 'sunrise-health', manageToken }),
        label,
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof PublicResourceNotFoundError && err.message === 'Appointment not found.',
      );
    }
  });
});
