import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDoctorNotificationEmail,
  deliverDoctorNotificationEmail,
  type DoctorNotificationEmailJob,
} from './doctor-notification-email';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '220e8400-e29b-41d4-a716-446655440000';
const appointmentId = '770e8400-e29b-41d4-a716-446655440000';
const doctorEmail = 'dr.asha@clivora.test';

const validRecipient = {
  doctorIsActive: true,
  userIsActive: true,
  userClinicId: clinicId,
  email: `  ${doctorEmail}  `,
};

const baseJob = {
  clinicId,
  appointmentId,
  clinicName: 'Sunrise Health',
  clinicTimezone: 'Asia/Kolkata',
  serviceName: 'General Consultation',
  visitType: 'in_clinic' as const,
  branchName: 'Main Branch',
  branchCity: 'Bengaluru',
  paymentStatus: 'due_at_clinic' as const,
  recipient: validRecipient,
};

const sendEmail = vi.fn();
const auditCreate = vi.fn();
const prisma = { auditLog: { create: auditCreate } };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  sendEmail.mockResolvedValue(undefined);
  auditCreate.mockResolvedValue({});
});

describe('doctor-notification-email', () => {
  it('formats confirmed, cancelled (with refund review), and rescheduled templates in clinic timezone', () => {
    const confirmed = buildDoctorNotificationEmail({
      ...baseJob,
      event: 'confirmed',
      startsAt: new Date('2026-06-15T04:00:00.000Z'), // 09:30 IST
    });
    expect(confirmed.subject).toBe('New appointment booked - Sunrise Health');
    expect(confirmed.text).toContain('Booking reference: 770E8400');
    expect(confirmed.text).toContain('Service: General Consultation');
    expect(confirmed.text).toContain('Visit type: In-clinic');
    expect(confirmed.text).toContain('Location: Main Branch, Bengaluru');
    expect(confirmed.text).toContain('Time: 2026-06-15 09:30 (Asia/Kolkata)');
    expect(confirmed.text).toContain('Payment: Pay at clinic');
    expect(confirmed.text).toContain('Portfolio demo notification - synthetic data only.');
    expect(confirmed.text).not.toContain(appointmentId);
    expect(confirmed.text).not.toContain(clinicId);

    const cancelled = buildDoctorNotificationEmail({
      ...baseJob,
      event: 'cancelled',
      visitType: 'virtual',
      paymentStatus: 'paid',
      startsAt: new Date('2026-06-15T04:00:00.000Z'),
      refundRequired: true,
    });
    expect(cancelled.subject).toBe('Appointment cancelled - Sunrise Health');
    expect(cancelled.text).toContain('Visit type: Virtual video consultation');
    expect(cancelled.text).toContain('Location: Online video consultation');
    expect(cancelled.text).toContain('Original time: 2026-06-15 09:30 (Asia/Kolkata)');
    expect(cancelled.text).toContain('Payment: Paid (test mode)');
    expect(cancelled.text).toContain('Refund review required (no refund has been processed).');
    expect(cancelled.text).not.toContain('Main Branch');

    const cancelledNoRefund = buildDoctorNotificationEmail({
      ...baseJob,
      event: 'cancelled',
      startsAt: new Date('2026-06-15T04:00:00.000Z'),
      refundRequired: false,
    });
    expect(cancelledNoRefund.text).not.toContain('Refund review required');

    const rescheduled = buildDoctorNotificationEmail({
      ...baseJob,
      event: 'rescheduled',
      paymentStatus: 'paid',
      previousStartsAt: new Date('2026-06-15T04:00:00.000Z'),
      newStartsAt: new Date('2026-06-15T05:30:00.000Z'),
    });
    expect(rescheduled.subject).toBe('Appointment rescheduled - Sunrise Health');
    expect(rescheduled.text).toContain('Previous time: 2026-06-15 09:30 (Asia/Kolkata)');
    expect(rescheduled.text).toContain('New time: 2026-06-15 11:00 (Asia/Kolkata)');
    expect(rescheduled.text).toContain('Payment: Paid (test mode)');
  });

  it('trims valid recipient email and sends without leaking sensitive data', async () => {
    const job: DoctorNotificationEmailJob = {
      ...baseJob,
      event: 'confirmed',
      startsAt: new Date('2026-06-15T04:00:00.000Z'),
    };
    const ok = await deliverDoctorNotificationEmail({
      prisma: prisma as never,
      emailService: { sendEmail },
      job,
    });
    expect(ok).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: doctorEmail,
        subject: 'New appointment booked - Sunrise Health',
      }),
    );
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('skips inactive doctor, inactive user, cross-clinic user, and missing email safely', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const badRecipients = [
      { ...validRecipient, doctorIsActive: false },
      { ...validRecipient, userIsActive: false },
      { ...validRecipient, userClinicId: otherClinicId },
      { ...validRecipient, userClinicId: null },
      { ...validRecipient, email: '   ' },
      { ...validRecipient, email: null },
    ];
    for (const recipient of badRecipients) {
      const ok = await deliverDoctorNotificationEmail({
        prisma: prisma as never,
        emailService: { sendEmail },
        job: {
          ...baseJob,
          event: 'confirmed',
          startsAt: new Date('2026-06-15T04:00:00.000Z'),
          recipient,
        },
      });
      expect(ok).toBe(false);
    }
    expect(sendEmail).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain(doctorEmail);
  });

  it('logs sanitized error, writes audit log, and swallows audit failures', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('Sensitive provider body');
    boom.name = 'EmailTimeoutError';
    sendEmail.mockRejectedValueOnce(boom);
    auditCreate.mockRejectedValueOnce(new Error('audit db down'));

    const ok = await deliverDoctorNotificationEmail({
      prisma: prisma as never,
      emailService: { sendEmail },
      job: {
        ...baseJob,
        event: 'rescheduled',
        previousStartsAt: new Date('2026-06-15T04:00:00.000Z'),
        newStartsAt: new Date('2026-06-15T05:30:00.000Z'),
      },
    });
    expect(ok).toBe(false);
    expect(auditCreate).toHaveBeenCalledWith({
      data: {
        clinicId,
        actorUserId: null,
        action: 'booking.doctor_email_failed',
        entity: 'appointment',
        entityId: appointmentId,
        details: {
          event: 'rescheduled',
          errorName: 'EmailTimeoutError',
          newStartsAt: '2026-06-15T05:30:00.000Z',
        },
      },
    });
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain(doctorEmail);
    expect(logged).not.toContain('Sensitive provider body');
  });
});
