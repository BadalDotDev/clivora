import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createBookingHistoryService } from './booking-history.service';
import type { createEmailService } from './email.service';
import { hashHoldToken } from './hold-token';
import { hashOtpCode } from './otp-crypto';
import { createPostConsultationService } from './post-consultation.service';
import { createPublicPostConsultationService } from './public-post-consultation.service';
import {
  cleanupSlotHoldDbFixture,
  setupSlotHoldDbFixture,
  type SlotHoldDbFixture,
} from './slot-hold.db.test-utils';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const otpSecret = 'z'.repeat(32);

describe.skipIf(!testDatabaseUrl)('post-consultation PostgreSQL integration', () => {
  let fx: SlotHoldDbFixture;
  const now = new Date('2026-12-30T10:00:00.000Z');
  const manageToken = 'cafebabe'.repeat(8);
  const item = { name: 'Paracetamol 500mg', dosage: '1 tab', frequency: 'BID', duration: '3 days' };
  const emailService = {
    sendEmail: async () => undefined,
  } as unknown as ReturnType<typeof createEmailService>;

  beforeAll(async () => {
    fx = await setupSlotHoldDbFixture(testDatabaseUrl!);
  });

  afterAll(async () => {
    if (fx?.prisma) {
      await fx.prisma.appointmentFeedback.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.prescription.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.consultationNote.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.historyOtp.deleteMany({ where: { clinicId: fx.clinicId } });
      await fx.prisma.auditLog.deleteMany({ where: { clinicId: fx.clinicId } });
    }
    await cleanupSlotHoldDbFixture(fx);
  });

  it('handles concurrent Rx publish, draft overwrite, feedback P2002, and History OTP attempt cap', async () => {
    const clinic = await fx.prisma.clinic.findUniqueOrThrow({
      where: { id: fx.clinicId },
      select: { slug: true },
    });
    const appt = await fx.prisma.appointment.create({
      data: {
        clinicId: fx.clinicId,
        branchId: fx.branchAId,
        doctorId: fx.doctorId,
        serviceId: fx.serviceId,
        patientId: fx.patientId,
        startsAt: new Date('2026-12-28T04:00:00.000Z'),
        endsAt: new Date('2026-12-28T04:30:00.000Z'),
        visitType: 'virtual',
        status: 'completed',
        holdExpiresAt: null,
        pricePaise: 50000,
        paymentMode: 'pay_at_clinic',
        paymentStatus: 'due_at_clinic',
        manageTokenHash: hashHoldToken(manageToken),
        manageTokenExpiresAt: new Date('2027-01-27T04:30:00.000Z'),
      },
    });

    const doctorSvc = createPostConsultationService({ prisma: fx.prisma, now: () => now });
    await doctorSvc.upsertPrescription(fx.clinicId, fx.userId, appt.id, { items: [item] });

    const publishResults = await Promise.allSettled([
      doctorSvc.publishPrescription(fx.clinicId, fx.userId, appt.id),
      doctorSvc.publishPrescription(fx.clinicId, fx.userId, appt.id),
    ]);
    expect(publishResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await expect(
      doctorSvc.upsertPrescription(fx.clinicId, fx.userId, appt.id, {
        items: [{ ...item, name: 'Overwrite attempt' }],
      }),
    ).rejects.toThrow();
    const rx = await fx.prisma.prescription.findUniqueOrThrow({
      where: { appointmentId_clinicId: { appointmentId: appt.id, clinicId: fx.clinicId } },
    });
    expect(rx.status).toBe('published');
    expect(JSON.stringify(rx.items)).not.toContain('Overwrite attempt');

    const audits = await fx.prisma.auditLog.count({
      where: { clinicId: fx.clinicId, entityId: appt.id, action: 'prescription.published' },
    });
    expect(audits).toBe(1);

    const publicSvc = createPublicPostConsultationService({ prisma: fx.prisma, now: () => now });
    const fbResults = await Promise.allSettled([
      publicSvc.submitFeedback({ clinicSlug: clinic.slug, manageToken, rating: 5 }),
      publicSvc.submitFeedback({ clinicSlug: clinic.slug, manageToken, rating: 4 }),
    ]);
    expect(fbResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);

    const otpId = randomUUID();
    const email = 'history-race@clivora.test';
    await fx.prisma.historyOtp.create({
      data: {
        id: otpId,
        clinicId: fx.clinicId,
        email,
        codeHash: hashOtpCode(
          otpSecret,
          {
            otpId,
            clinicId: fx.clinicId,
            appointmentId: 'history',
            purpose: 'booking_verify',
            email,
          },
          '987654',
        ),
        expiresAt: new Date(now.getTime() + 600_000),
      },
    });
    const historySvc = createBookingHistoryService({
      prisma: fx.prisma,
      emailService,
      otpSecret,
      now: () => now,
    });
    await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        historySvc.verifyHistoryOtp({ clinicSlug: clinic.slug, email, code: '000000' }),
      ),
    );
    const otpRow = await fx.prisma.historyOtp.findUniqueOrThrow({ where: { id: otpId } });
    expect(otpRow.attempts).toBe(5);
    expect(otpRow.revokedAt).not.toBeNull();

    // Concurrent resend requests for the same patient must serialize on the patient lock
    // and deliver strictly one email inside the 60-second cooldown window.
    const patient = await fx.prisma.patient.findUniqueOrThrow({
      where: { id: fx.patientId },
      select: { email: true },
    });
    let sendCount = 0;
    const countingEmail = {
      sendEmail: async () => {
        sendCount += 1;
      },
    } as unknown as ReturnType<typeof createEmailService>;
    const resendSvc = createBookingHistoryService({
      prisma: fx.prisma,
      emailService: countingEmail,
      otpSecret,
      now: () => now,
    });
    await Promise.all([
      resendSvc.requestHistoryOtp({ clinicSlug: clinic.slug, email: patient.email }),
      resendSvc.requestHistoryOtp({ clinicSlug: clinic.slug, email: patient.email }),
    ]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(sendCount).toBe(1);
    const activeOtps = await fx.prisma.historyOtp.count({
      where: { clinicId: fx.clinicId, email: patient.email, revokedAt: null, usedAt: null },
    });
    expect(activeOtps).toBe(1);
  });
});
