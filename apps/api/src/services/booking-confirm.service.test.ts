import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { createBookingConfirmService } from './booking-confirm.service';
import {
  BookingAlreadyConfirmedError,
  HoldExpiredError,
  OtpRequiredError,
  PaymentRequiredError,
} from './booking.errors';
import { generateHoldToken, hashHoldToken } from './hold-token';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const patientId = '990e8400-e29b-41d4-a716-446655440000';
const holdToken = generateHoldToken();
const holdTokenHash = hashHoldToken(holdToken);
const now = new Date('2026-06-15T00:05:00.000Z');
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };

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
  holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
  holdTokenHash,
  otpVerifiedAt: new Date('2026-06-15T00:04:00.000Z'),
  otpVerifiedEmail: patient.email,
  branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru' },
  doctor: { specialty: 'General', user: { name: 'Dr. Asha' } },
  service: { name: 'Consult' },
};

const m = {
  clinicFindUnique: vi.fn(),
  apptFindUnique: vi.fn(),
  apptUpdateMany: vi.fn(),
  patientUpsert: vi.fn(),
  auditCreate: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
};

const prisma = {
  clinic: { findUnique: m.clinicFindUnique },
  appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
  auditLog: { create: m.auditCreate },
  $transaction: m.transaction,
} as unknown as PrismaClient;

beforeEach(() => {
  vi.clearAllMocks();
  m.clinicFindUnique.mockResolvedValue({ id: clinicId, name: 'Sunrise', timezone: 'Asia/Kolkata' });
  m.apptFindUnique.mockResolvedValue(baseAppt);
  m.apptUpdateMany.mockResolvedValue({ count: 1 });
  m.patientUpsert.mockResolvedValue({ id: patientId });
  m.auditCreate.mockResolvedValue({});
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.sendEmail.mockResolvedValue(undefined);
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: { findUnique: m.apptFindUnique, updateMany: m.apptUpdateMany },
      patient: { upsert: m.patientUpsert },
      auditLog: { create: m.auditCreate },
      $queryRaw: m.queryRaw,
    }),
  );
});

describe('createBookingConfirmService', () => {
  it('upserts patient, confirms pay-at-clinic booking, writes audit log, and sends .ics email', async () => {
    const service = createBookingConfirmService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      now: () => now,
    });

    const result = await service.confirmPayAtClinicBooking({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken,
      patient,
    });

    expect(result.booking).toMatchObject({
      appointmentId: holdId,
      status: 'confirmed',
      paymentMode: 'pay_at_clinic',
      paymentStatus: 'due_at_clinic',
      currency: 'INR',
      pricePaise: 50000,
    });
    expect(result.booking).not.toHaveProperty('patientId');
    expect(result.booking.manageToken).toMatch(/^[a-f0-9]{64}$/);
    expect(m.patientUpsert).toHaveBeenCalledTimes(1);
    expect(m.apptUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientId,
          status: 'confirmed',
          holdExpiresAt: null,
          paymentStatus: 'due_at_clinic',
          manageTokenHash: hashHoldToken(result.booking.manageToken),
        }),
      }),
    );
    expect(m.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: patient.email,
        attachments: [expect.objectContaining({ name: 'appointment.ics' })],
      }),
    );
  });

  it('keeps booking confirmed even when confirmation email delivery fails', async () => {
    m.sendEmail.mockRejectedValueOnce(new Error('Brevo timeout'));
    const service = createBookingConfirmService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      now: () => now,
    });

    const result = await service.confirmPayAtClinicBooking({
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken,
      patient,
    });
    expect(result.booking.status).toBe('confirmed');
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'booking.confirmation_email_failed' }),
      }),
    );
  });

  it('rejects unverified email, online_test holds, expired holds, and duplicate confirmation', async () => {
    const service = createBookingConfirmService({
      prisma,
      emailService: { sendEmail: m.sendEmail },
      now: () => now,
    });

    m.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce({
      ...baseAppt,
      otpVerifiedEmail: 'other@clivora.test',
    });
    await expect(
      service.confirmPayAtClinicBooking({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        patient,
      }),
    ).rejects.toBeInstanceOf(OtpRequiredError);
    expect(m.patientUpsert).not.toHaveBeenCalled();

    m.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce({
      ...baseAppt,
      paymentMode: 'online_test',
    });
    await expect(
      service.confirmPayAtClinicBooking({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        patient,
      }),
    ).rejects.toBeInstanceOf(PaymentRequiredError);

    m.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce({
      ...baseAppt,
      holdExpiresAt: now,
    });
    await expect(
      service.confirmPayAtClinicBooking({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        patient,
      }),
    ).rejects.toBeInstanceOf(HoldExpiredError);

    m.apptFindUnique.mockResolvedValueOnce(baseAppt).mockResolvedValueOnce({
      ...baseAppt,
      status: 'confirmed',
    });
    await expect(
      service.confirmPayAtClinicBooking({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken,
        patient,
      }),
    ).rejects.toBeInstanceOf(BookingAlreadyConfirmedError);
    expect(m.sendEmail).not.toHaveBeenCalled();
  });
});
