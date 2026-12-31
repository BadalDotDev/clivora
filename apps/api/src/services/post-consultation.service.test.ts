import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { AppointmentNotFoundError } from './clinic-appointments.helpers';
import { hashHoldToken } from './hold-token';
import {
  FeedbackAlreadySubmittedError,
  FeedbackNotAllowedError,
  PrescriptionAlreadyPublishedError,
  PrescriptionNotFoundError,
} from './post-consultation.helpers';
import { createPostConsultationService } from './post-consultation.service';
import { createPublicPostConsultationService } from './public-post-consultation.service';

const clinicId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const doctorId = '33333333-3333-4333-8333-333333333333';
const appointmentId = '44444444-4444-4444-8444-444444444444';
const manageToken = 'a'.repeat(64);

const now = new Date('2026-12-31T08:00:00.000Z');
const item = {
  name: 'Paracetamol 500mg',
  dosage: '1 tablet',
  frequency: 'Twice daily',
  duration: '3 days',
};

const baseAppt = {
  id: appointmentId,
  clinicId,
  doctorId,
  branchId: '55555555-5555-4555-8555-555555555555',
  serviceId: '66666666-6666-4666-8666-666666666666',
  visitType: 'virtual' as const,
  status: 'completed' as const,
  startsAt: new Date('2026-12-31T06:00:00.000Z'),
  manageTokenHash: hashHoldToken(manageToken),
  manageTokenExpiresAt: new Date('2027-01-30T06:00:00.000Z'),
  clinic: { name: 'Harborview Clinic', timezone: 'Asia/Kolkata' },
  branch: { name: 'Bandra', city: 'Mumbai', isActive: true },
  service: { name: 'General Consult', isActive: true },
  doctor: { specialty: 'General Medicine', isActive: true, user: { name: 'Dr. Nair' } },
  patient: { name: 'Riya Shah', email: 'riya@example.com' },
  consultationNote: null,
  prescription: null,
  feedback: null,
};

const m = {
  doctorFindFirst: vi.fn(),
  apptFindFirst: vi.fn(),
  apptFindUnique: vi.fn(),
  clinicFindUnique: vi.fn(),
  rxUpdateMany: vi.fn(),
  rxFindUniqueOrThrow: vi.fn(),
  auditCreate: vi.fn(),
  feedbackCreate: vi.fn(),
  queryRaw: vi.fn(),
};

const prisma = {
  doctor: { findFirst: m.doctorFindFirst },
  appointment: { findFirst: m.apptFindFirst, findUnique: m.apptFindUnique },
  clinic: { findUnique: m.clinicFindUnique },
  prescription: { updateMany: m.rxUpdateMany, findUniqueOrThrow: m.rxFindUniqueOrThrow },
  auditLog: { create: m.auditCreate },
  appointmentFeedback: { create: m.feedbackCreate },
  $queryRaw: m.queryRaw,
  $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
} as unknown as PrismaClient;

beforeEach(() => {
  vi.clearAllMocks();
  m.queryRaw.mockResolvedValue([]);
  m.doctorFindFirst.mockResolvedValue({ id: doctorId, isActive: true });
  m.clinicFindUnique.mockResolvedValue({
    id: clinicId,
    name: 'Harborview Clinic',
    slug: 'harborview-clinic',
    timezone: 'Asia/Kolkata',
  });
});

describe('post-consultation services', () => {
  it('enforces doctor isolation and prevents editing published prescriptions', async () => {
    const service = createPostConsultationService({ prisma, now: () => now });

    m.apptFindFirst.mockResolvedValueOnce(null);
    await expect(
      service.getDoctorPostConsultation(clinicId, userId, appointmentId),
    ).rejects.toBeInstanceOf(AppointmentNotFoundError);

    m.apptFindUnique.mockResolvedValueOnce({
      ...baseAppt,
      prescription: {
        status: 'published',
        items: [item],
        notes: null,
        publishedAt: now,
        updatedAt: now,
      },
    });
    await expect(
      service.upsertPrescription(clinicId, userId, appointmentId, { items: [item] }),
    ).rejects.toBeInstanceOf(PrescriptionAlreadyPublishedError);
  });

  it('publishes a draft prescription atomically with an audit log entry', async () => {
    const service = createPostConsultationService({ prisma, now: () => now });
    const draftRx = {
      status: 'draft',
      items: [item],
      notes: 'After meals',
      publishedAt: null,
      updatedAt: now,
    };
    m.apptFindUnique.mockResolvedValueOnce({ ...baseAppt, prescription: draftRx });
    m.rxUpdateMany.mockResolvedValueOnce({ count: 1 });
    m.rxFindUniqueOrThrow.mockResolvedValueOnce({
      ...draftRx,
      status: 'published',
      publishedAt: now,
    });

    const res = await service.publishPrescription(clinicId, userId, appointmentId);
    expect(res.prescription?.status).toBe('published');
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'prescription.published',
          entityId: appointmentId,
        }),
      }),
    );
  });

  it('hides draft prescriptions from guests and guards feedback submission', async () => {
    const publicService = createPublicPostConsultationService({ prisma, now: () => now });
    const draftRx = {
      status: 'draft',
      items: [item],
      notes: null,
      publishedAt: null,
      updatedAt: now,
    };

    m.apptFindFirst.mockResolvedValueOnce({ ...baseAppt, prescription: draftRx });
    const data = await publicService.getManagedPostConsultation({
      clinicSlug: 'harborview-clinic',
      manageToken,
    });
    expect(data.prescription).toBeNull();
    expect(data.followUp?.clinicSlug).toBe('harborview-clinic');

    m.apptFindFirst.mockResolvedValueOnce({ ...baseAppt, prescription: draftRx });
    await expect(
      publicService.getManagedPrescriptionPdf({ clinicSlug: 'harborview-clinic', manageToken }),
    ).rejects.toBeInstanceOf(PrescriptionNotFoundError);

    m.apptFindFirst.mockResolvedValueOnce({ ...baseAppt, status: 'confirmed' });
    await expect(
      publicService.submitFeedback({
        clinicSlug: 'harborview-clinic',
        manageToken,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(FeedbackNotAllowedError);

    m.apptFindFirst.mockResolvedValueOnce(baseAppt);
    m.feedbackCreate.mockRejectedValueOnce({ code: 'P2002' });
    await expect(
      publicService.submitFeedback({
        clinicSlug: 'harborview-clinic',
        manageToken,
        rating: 5,
      }),
    ).rejects.toBeInstanceOf(FeedbackAlreadySubmittedError);
  });
});
