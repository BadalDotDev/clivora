import { describe, expect, it } from 'vitest';
import {
  bookingConfirmationSchema,
  confirmBookingSchema,
  guestPatientSchema,
  holdOwnershipSchema,
  holdTokenSchema,
  manageTokenSchema,
  otpCodeSchema,
  publicHoldWithTokenResponseSchema,
  requestBookingOtpSchema,
  verifyBookingOtpSchema,
} from './booking.schema';

const validToken = 'a'.repeat(64);
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const validPatient = {
  name: '  Asha Rao  ',
  email: '  Asha@Clivora.Test ',
  phone: '+91 98765 43210',
};

describe('booking schemas', () => {
  it('validates opaque 64-char lowercase hex hold and manage tokens without trimming', () => {
    expect(holdTokenSchema.safeParse(validToken).success).toBe(true);
    expect(manageTokenSchema.safeParse(validToken).success).toBe(true);

    for (const bad of [
      ` ${validToken}`,
      validToken.toUpperCase(),
      'a'.repeat(63),
      'g'.repeat(64),
    ]) {
      expect(holdTokenSchema.safeParse(bad).success).toBe(false);
      expect(manageTokenSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('validates 6-digit OTP codes strictly without trimming', () => {
    expect(otpCodeSchema.safeParse('042918').success).toBe(true);
    for (const bad of [' 12345', '12345', '1234567', '12345a']) {
      expect(otpCodeSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('normalizes guest patient fields and rejects unexpected keys', () => {
    const parsed = guestPatientSchema.parse(validPatient);
    expect(parsed).toEqual({
      name: 'Asha Rao',
      email: 'asha@clivora.test',
      phone: '+91 98765 43210',
    });

    for (const badPhone of ['123', '+(((((((', '-------', '+1-2-3', '123 456']) {
      expect(guestPatientSchema.safeParse({ ...validPatient, phone: badPhone }).success).toBe(
        false,
      );
    }
    expect(guestPatientSchema.safeParse({ ...validPatient, clinicId: branchId }).success).toBe(
      false,
    );
  });

  it('validates hold ownership, OTP request/verify, and confirm schemas strictly', () => {
    expect(holdOwnershipSchema.safeParse({ holdToken: validToken }).success).toBe(true);
    expect(holdOwnershipSchema.safeParse({ holdToken: validToken, extra: true }).success).toBe(
      false,
    );

    expect(
      requestBookingOtpSchema.safeParse({
        clinicSlug: '  Sunrise-Health ',
        holdId,
        holdToken: validToken,
        patient: validPatient,
      }).success,
    ).toBe(true);
    expect(
      requestBookingOtpSchema.safeParse({ holdId, holdToken: validToken, patient: validPatient })
        .success,
    ).toBe(false);

    expect(
      verifyBookingOtpSchema.safeParse({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: validToken,
        email: 'Asha@Clivora.Test',
        code: '123456',
      }).success,
    ).toBe(true);
    expect(
      verifyBookingOtpSchema.safeParse({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: validToken,
        email: 'asha@clivora.test',
        code: '123456',
        clinicId: branchId,
      }).success,
    ).toBe(false);

    expect(
      confirmBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: validToken,
        patient: validPatient,
      }).success,
    ).toBe(true);
    expect(
      confirmBookingSchema.safeParse({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: validToken,
        patient: validPatient,
        pricePaise: 0,
      }).success,
    ).toBe(false);
  });

  it('validates hold-with-token and booking confirmation responses without internal fields', () => {
    expect(
      publicHoldWithTokenResponseSchema.safeParse({
        hold: {
          id: holdId,
          doctorId,
          branchId,
          serviceId,
          visitType: 'virtual',
          startsAt: '2026-06-15T04:00:00.000Z',
          endsAt: '2026-06-15T04:30:00.000Z',
          status: 'held',
          holdExpiresAt: '2026-06-15T00:10:00.000Z',
          pricePaise: 50000,
          paymentMode: 'online_test',
        },
        holdToken: validToken,
      }).success,
    ).toBe(true);

    const confirmation = {
      appointmentId: holdId,
      status: 'confirmed',
      branchId,
      doctorId,
      serviceId,
      visitType: 'in_clinic',
      startsAt: '2026-06-15T04:00:00.000Z',
      endsAt: '2026-06-15T04:30:00.000Z',
      pricePaise: 50000,
      currency: 'INR',
      paymentMode: 'pay_at_clinic',
      paymentStatus: 'due_at_clinic',
      manageToken: validToken,
    };
    expect(bookingConfirmationSchema.safeParse(confirmation).success).toBe(true);
    expect(
      bookingConfirmationSchema.safeParse({ ...confirmation, clinicId: branchId }).success,
    ).toBe(false);
  });
});
