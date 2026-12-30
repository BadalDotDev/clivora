import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingConfirmService } from './booking-confirm.service';
import { createBookingOtpService } from './booking-otp.service';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  HoldNotActiveError,
} from './booking.errors';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const otpSecret = 'otp-secret-value-that-is-at-least-32-characters';
const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const patientId = '990e8400-e29b-41d4-a716-446655440000';
const holdToken = generateHoldToken();
const holdTokenHash = hashHoldToken(holdToken);
const now = new Date('2026-06-15T00:10:00.000Z');
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };
const baseInput = { clinicSlug: 'sunrise', holdId, holdToken, patient };
const verifyInput = {
  clinicSlug: 'sunrise',
  holdId,
  holdToken,
  email: patient.email,
  code: '123456',
};

const baseAppt = {
  id: holdId,
  clinicId,
  branchId,
  doctorId,
  serviceId,
  visitType: 'in_clinic' as const,
  startsAt: new Date('2026-06-15T04:00:00.000Z'),
  endsAt: new Date('2026-06-15T04:30:00.000Z'),
  status: 'held',
  pricePaise: 50000,
  paymentMode: 'pay_at_clinic' as const,
  holdExpiresAt: new Date('2026-06-15T00:20:00.000Z'),
  holdTokenHash,
  otpVerifiedAt: new Date('2026-06-15T00:04:00.000Z'),
  otpVerifiedEmail: patient.email,
  branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru' },
  doctor: { isActive: true, specialty: 'General', user: { name: 'Dr. Asha' } },
  service: { name: 'Consult' },
};

const m = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdate: vi.fn(),
  apptUpdateMany: vi.fn(),
  otpCreate: vi.fn(),
  otpUpdateMany: vi.fn(),
  patientUpsert: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  sendEmail: vi.fn(),
};
let txResolved = false;
let txThrew = false;

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
  auditLog: { create: m.auditCreate },
  $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
    txResolved = false;
    txThrew = false;
    try {
      const result = await cb({
        appointment: {
          findUnique: m.apptFindUnique,
          update: m.apptUpdate,
          updateMany: m.apptUpdateMany,
        },
        emailOtp: { findFirst: vi.fn(), create: m.otpCreate, updateMany: m.otpUpdateMany },
        patient: { upsert: m.patientUpsert },
        auditLog: { create: m.auditCreate },
        $queryRaw: m.queryRaw,
      });
      txResolved = true;
      return result;
    } catch (error) {
      txThrew = true;
      throw error;
    }
  }),
} as unknown as PrismaClient;

function makeRuns() {
  const emailService = { sendEmail: m.sendEmail };
  const otp = createBookingOtpService({ prisma, emailService, otpSecret, now: () => now });
  const confirm = createBookingConfirmService({ prisma, emailService, now: () => now });
  return {
    confirm,
    runs: [
      () => otp.requestBookingOtp(baseInput),
      () => otp.verifyBookingOtp(verifyInput),
      () => confirm.confirmPayAtClinicBooking(baseInput),
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  txResolved = false;
  txThrew = false;
  m.clinicFindUnique.mockResolvedValue({ id: clinicId, name: 'Sunrise', timezone: 'Asia/Kolkata' });
  m.apptFindUnique.mockResolvedValue(baseAppt);
  m.apptUpdate.mockResolvedValue({});
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.patientUpsert.mockResolvedValue({ id: patientId });
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.sendEmail.mockResolvedValue(undefined);
});

describe('booking hold expiry commit-before-throw', () => {
  it('commits expiry outcome before throwing HoldExpiredError across all three flows', async () => {
    const expiredAppt = { ...baseAppt, holdExpiresAt: now };
    for (const run of makeRuns().runs) {
      m.apptUpdateMany.mockClear();
      m.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce(expiredAppt);
      await expect(run()).rejects.toBeInstanceOf(HoldExpiredError);
      expect(txResolved).toBe(true);
      expect(txThrew).toBe(false);
      expect(m.apptUpdateMany).toHaveBeenCalledWith({
        where: { id: holdId, clinicId, status: 'held' },
        data: { status: 'expired' },
      });
    }
    expect(m.patientUpsert).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('throws HoldExpiredError without side effects when hold is already expired', async () => {
    const expiredRow = { ...baseAppt, status: 'expired', holdExpiresAt: now };
    for (const run of makeRuns().runs) {
      m.apptFindUnique.mockResolvedValueOnce(expiredRow).mockResolvedValueOnce(expiredRow);
      await expect(run()).rejects.toBeInstanceOf(HoldExpiredError);
      expect(txResolved).toBe(true);
      expect(txThrew).toBe(false);
    }
    expect(m.apptUpdateMany).not.toHaveBeenCalled();
    expect(m.otpCreate).not.toHaveBeenCalled();
    expect(m.otpUpdateMany).not.toHaveBeenCalled();
    expect(m.patientUpsert).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
    expect(m.sendEmail).not.toHaveBeenCalled();
  });

  it('maps confirm updateMany count: 0 conflict states accurately on re-read', async () => {
    const { confirm } = makeRuns();
    const row = (status: string, holdExpiresAt: Date | null, hash = holdTokenHash) => ({
      status,
      holdExpiresAt,
      holdTokenHash: hash,
    });
    const scenarios = [
      [row('expired', null), HoldExpiredError],
      [row('held', now), HoldExpiredError],
      [row('held', null), HoldExpiredError],
      [row('cancelled', null), HoldNotActiveError],
      [row('completed', null), HoldNotActiveError],
      [row('no_show', null), HoldNotActiveError],
      [row('confirmed', null), BookingAlreadyConfirmedError],
      [null, PublicResourceNotFoundError],
      [row('confirmed', null, '0'.repeat(64)), PublicResourceNotFoundError],
      [row('held', baseAppt.holdExpiresAt), BookingAlreadyConfirmedError],
    ] as const;

    for (const [latest, expectedError] of scenarios) {
      m.apptUpdateMany.mockResolvedValueOnce({ count: 0 });
      m.apptFindUnique
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce(baseAppt)
        .mockResolvedValueOnce(latest);
      await expect(confirm.confirmPayAtClinicBooking(baseInput)).rejects.toBeInstanceOf(
        expectedError,
      );
    }
    expect(m.sendEmail).not.toHaveBeenCalled();
  });
});
