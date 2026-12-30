import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hashHoldToken } from './hold-token';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';
import { syncVideoOnAppointmentTransition } from './video-consultation.helpers';
import { createVideoConsultationService } from './video-consultation.service';
import type { VideoTokenProvider } from './video-token.provider';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('VideoConsultation PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const manageToken = 'deadbeef'.repeat(8);
  const startsAt = new Date('2026-12-28T04:00:00.000Z');
  const endsAt = new Date('2026-12-28T04:30:00.000Z');
  const joinNow = new Date('2026-12-28T04:05:00.000Z');

  const tokenProvider: VideoTokenProvider = {
    assertConfigured: vi.fn(),
    issueToken: vi.fn((input) => ({
      provider: 'agora' as const,
      appId: 'db-test-app-id',
      channelName: input.channelName,
      token: `db-tok-${input.uid}`,
      uid: input.uid,
      role: input.role,
      expiresAt: new Date(input.issuedAt.getTime() + input.ttlSeconds * 1000).toISOString(),
    })),
  };

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.videoConsultation.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('creates one consultation row, preserves concurrent join timestamps, and syncs cancellation', async () => {
    const appt = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        patientId: fx.patientId,
        startsAt,
        endsAt,
        visitType: 'virtual',
        status: 'confirmed',
        holdExpiresAt: null,
        pricePaise: 50000,
        paymentMode: 'pay_at_clinic',
        paymentStatus: 'due_at_clinic',
        manageTokenHash: hashHoldToken(manageToken),
        manageTokenExpiresAt: new Date('2027-01-27T04:30:00.000Z'),
      },
    });
    const clinic = await fx.prisma.clinic.findUniqueOrThrow({
      where: { id: fx.clinicId },
      select: { slug: true },
    });
    const service = createVideoConsultationService({
      prisma: fx.prisma,
      tokenProvider,
      now: () => joinNow,
    });

    await Promise.all([
      service.joinAsDoctor(fx.clinicId, fx.userId, appt.id),
      service.joinAsPatient({ clinicSlug: clinic.slug, manageToken }),
    ]);

    const row = await fx.prisma.videoConsultation.findUniqueOrThrow({
      where: { appointmentId: appt.id },
    });
    expect(row.doctorJoinedAt).not.toBeNull();
    expect(row.patientJoinedAt).not.toBeNull();
    expect(row.status).toBe('live');

    await fx.prisma.$transaction((tx) =>
      syncVideoOnAppointmentTransition(tx, {
        clinicId: fx.clinicId,
        appointmentIds: [appt.id],
        targetStatus: 'cancelled',
        now: joinNow,
      }),
    );
    const cancelled = await fx.prisma.videoConsultation.findUniqueOrThrow({
      where: { appointmentId: appt.id },
    });
    expect(cancelled.status).toBe('cancelled');
  });
});
