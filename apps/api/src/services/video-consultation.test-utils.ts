import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { hashHoldToken } from './hold-token';
import { createVideoConsultationService } from './video-consultation.service';
import type { VideoTokenProvider } from './video-token.provider';

export const testClinicId = '11111111-1111-4111-8111-111111111111';
export const testDoctorId = '22222222-2222-4222-8222-222222222222';
export const testUserId = '33333333-3333-4333-8333-333333333333';
export const testApptId = '44444444-4444-4444-8444-444444444444';
export const testManageToken = 'abcd1234'.repeat(8);
export const testStartsAt = new Date('2026-12-30T10:00:00.000Z');
export const testEndsAt = new Date('2026-12-30T10:30:00.000Z');

export function makeVideoAppt(overrides: Record<string, unknown> = {}) {
  return {
    id: testApptId,
    clinicId: testClinicId,
    doctorId: testDoctorId,
    visitType: 'virtual',
    status: 'confirmed',
    startsAt: testStartsAt,
    endsAt: testEndsAt,
    manageTokenHash: hashHoldToken(testManageToken),
    manageTokenExpiresAt: new Date('2027-01-29T10:30:00.000Z'),
    clinic: { id: testClinicId, name: 'Sunrise Clinic', timezone: 'Asia/Kolkata' },
    doctor: { user: { name: 'Dr. Asha' } },
    service: { name: 'Video Consult' },
    patient: { email: 'guest@example.com' },
    videoConsultation: null,
    ...overrides,
  };
}

export function makeVideoHarness(
  appt = makeVideoAppt(),
  currentTime = new Date('2026-12-30T09:50:00.000Z'),
) {
  const consultationRow = {
    id: '55555555-5555-4555-8555-555555555555',
    channelName: 'clv_channel123',
    status: 'scheduled' as 'scheduled' | 'live' | 'ended' | 'cancelled',
    doctorJoinedAt: null as Date | null,
    patientJoinedAt: null as Date | null,
    endedAt: null as Date | null,
  };
  let insideTx = false;
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'locked' }]),
    appointment: { findUnique: vi.fn().mockResolvedValue(appt) },
    videoConsultation: {
      upsert: vi.fn().mockImplementation(async () => consultationRow),
      updateMany: vi.fn().mockImplementation(async ({ data }) => {
        if (data.doctorJoinedAt && !consultationRow.doctorJoinedAt) {
          consultationRow.doctorJoinedAt = data.doctorJoinedAt;
        }
        if (data.patientJoinedAt && !consultationRow.patientJoinedAt) {
          consultationRow.patientJoinedAt = data.patientJoinedAt;
        }
        if (data.status) consultationRow.status = data.status;
        if (data.endedAt) consultationRow.endedAt = data.endedAt;
        return { count: 1 };
      }),
      findUnique: vi.fn().mockImplementation(async () => ({ ...consultationRow })),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    clinic: { findUnique: vi.fn().mockResolvedValue({ id: testClinicId }) },
    doctor: { findFirst: vi.fn().mockResolvedValue({ id: testDoctorId, isActive: true }) },
    appointment: {
      findUnique: vi.fn().mockResolvedValue(appt),
      findFirst: vi.fn().mockResolvedValue(appt),
    },
    $transaction: vi.fn().mockImplementation(async (fn: (client: typeof tx) => unknown) => {
      insideTx = true;
      try {
        return await fn(tx);
      } finally {
        insideTx = false;
      }
    }),
  };
  const tokenProvider: VideoTokenProvider = {
    assertConfigured: vi.fn(),
    issueToken: vi.fn((input) => {
      if (insideTx) throw new Error('Token signed inside transaction!');
      return {
        provider: 'agora' as const,
        appId: 'app-id',
        channelName: input.channelName,
        token: `tok-${input.uid}`,
        uid: input.uid,
        role: input.role,
        expiresAt: new Date(input.issuedAt.getTime() + input.ttlSeconds * 1000).toISOString(),
      };
    }),
  };
  const service = createVideoConsultationService({
    prisma: prisma as unknown as PrismaClient,
    tokenProvider,
    now: () => currentTime,
  });
  return { service, prisma, tx, tokenProvider, consultationRow };
}
