import { describe, expect, it } from 'vitest';
import {
  patientVideoAuthSchema,
  videoCredentialsSchema,
  videoJoinResponseSchema,
  videoRecoveryRequestSchema,
  videoRecoveryVerifySchema,
  videoSessionSummarySchema,
} from './video-consultation.schema';

const validToken = 'a1b2c3d4'.repeat(8);

describe('video consultation shared schemas', () => {
  it('validates patient video auth strictly and rejects unknown fields', () => {
    expect(
      patientVideoAuthSchema.safeParse({ clinicSlug: 'sunrise-clinic', manageToken: validToken })
        .success,
    ).toBe(true);
    expect(
      patientVideoAuthSchema.safeParse({
        clinicSlug: 'sunrise-clinic',
        manageToken: validToken,
        clinicId: 'injected',
      }).success,
    ).toBe(false);
    expect(
      patientVideoAuthSchema.safeParse({ clinicSlug: 'sunrise-clinic', manageToken: 'short' })
        .success,
    ).toBe(false);
  });

  it('normalizes bookingReference and email on recovery schemas', () => {
    const req = videoRecoveryRequestSchema.parse({
      clinicSlug: 'sunrise-clinic',
      bookingReference: ' a1b2c3d4 ',
      email: ' Guest@Example.COM ',
    });
    expect(req.bookingReference).toBe('A1B2C3D4');
    expect(req.email).toBe('guest@example.com');

    expect(
      videoRecoveryRequestSchema.safeParse({
        clinicSlug: 'sunrise-clinic',
        bookingReference: 'NOTHEX!!',
        email: 'guest@example.com',
      }).success,
    ).toBe(false);

    expect(
      videoRecoveryVerifySchema.safeParse({
        clinicSlug: 'sunrise-clinic',
        bookingReference: 'a1b2c3d4',
        email: 'guest@example.com',
        code: '123456',
      }).success,
    ).toBe(true);
    expect(
      videoRecoveryVerifySchema.safeParse({
        clinicSlug: 'sunrise-clinic',
        bookingReference: 'a1b2c3d4',
        email: 'guest@example.com',
        code: '12ab',
      }).success,
    ).toBe(false);
  });

  it('validates credentials and join responses strictly', () => {
    const creds = {
      provider: 'agora' as const,
      appId: 'agora-app-id',
      channelName: 'clv_0123456789abcdef',
      token: 'rtc-token',
      uid: 1,
      role: 'doctor' as const,
      expiresAt: '2026-12-30T11:00:00.000Z',
    };
    expect(videoCredentialsSchema.safeParse(creds).success).toBe(true);
    expect(videoCredentialsSchema.safeParse({ ...creds, uid: 0 }).success).toBe(false);

    const consultation = {
      status: 'live' as const,
      doctorJoinedAt: '2026-12-30T10:00:00.000Z',
      patientJoinedAt: null,
      endedAt: null,
      canJoin: true,
      windowOpensAt: '2026-12-30T09:45:00.000Z',
      windowClosesAt: '2026-12-30T11:00:00.000Z',
    };
    expect(videoSessionSummarySchema.safeParse(consultation).success).toBe(true);
    expect(
      videoJoinResponseSchema.safeParse({
        consultation,
        credentials: creds,
        appointment: {
          bookingReference: 'A1B2C3D4',
          startsAt: '2026-12-30T10:00:00.000Z',
          endsAt: '2026-12-30T10:30:00.000Z',
          clinicName: 'Sunrise Clinic',
          clinicTimezone: 'Asia/Kolkata',
          doctorLabel: 'Dr. Asha',
          serviceName: 'Video Consult',
        },
      }).success,
    ).toBe(true);
  });
});
