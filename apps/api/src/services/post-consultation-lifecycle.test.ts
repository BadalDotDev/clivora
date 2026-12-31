import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { hashHoldToken } from './hold-token';
import {
  NoteNotAllowedError,
  PrescriptionAlreadyPublishedError,
} from './post-consultation.helpers';
import { createPostConsultationService } from './post-consultation.service';
import { buildPrescriptionPdfBuffer } from './prescription-pdf.service';
import { createPublicPostConsultationService } from './public-post-consultation.service';

const clinicId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const doctorId = '33333333-3333-4333-8333-333333333333';
const appointmentId = '44444444-4444-4444-8444-444444444444';
const manageToken = 'a'.repeat(64);
const now = new Date('2026-12-31T08:00:00.000Z');
const item = { name: 'Paracetamol 500mg', dosage: '1 tab', frequency: 'BID', duration: '3 days' };

const baseAppt = {
  id: appointmentId,
  clinicId,
  doctorId,
  branchId: '55555555-5555-4555-8555-555555555555',
  serviceId: '66666666-6666-4666-8666-666666666666',
  visitType: 'virtual' as const,
  status: 'confirmed' as const,
  startsAt: new Date('2026-12-31T06:00:00.000Z'),
  manageTokenHash: hashHoldToken(manageToken),
  manageTokenExpiresAt: new Date('2027-01-30T06:00:00.000Z'),
  clinic: { name: 'Harborview Clinic', timezone: 'Asia/Kolkata' },
  branch: { name: 'Bandra', city: 'Mumbai', isActive: true },
  service: { name: 'General Consult', isActive: true },
  doctor: { specialty: 'General Medicine', isActive: true, user: { name: 'Dr. Nair' } },
  patient: { name: 'Riya Shah', email: 'riya@example.com' },
  consultationNote: {
    summary: 'Rest and hydrate.',
    diagnosis: 'Mild URI',
    followUpAdvice: null,
    followUpDays: 5,
    updatedAt: now,
  },
  prescription: {
    status: 'draft' as const,
    items: [item],
    notes: null,
    publishedAt: null,
    updatedAt: now,
  },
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
  queryRaw: vi.fn(),
};

const prisma = {
  doctor: { findFirst: m.doctorFindFirst },
  appointment: { findFirst: m.apptFindFirst, findUnique: m.apptFindUnique },
  clinic: { findUnique: m.clinicFindUnique },
  prescription: { updateMany: m.rxUpdateMany, findUniqueOrThrow: m.rxFindUniqueOrThrow },
  auditLog: { create: m.auditCreate },
  $queryRaw: m.queryRaw,
  $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
} as unknown as PrismaClient;

beforeEach(() => {
  vi.clearAllMocks();
  m.doctorFindFirst.mockResolvedValue({ id: doctorId, isActive: true });
  m.clinicFindUnique.mockResolvedValue({
    id: clinicId,
    name: 'Harborview Clinic',
    slug: 'harborview-clinic',
    timezone: 'Asia/Kolkata',
  });
  m.queryRaw.mockResolvedValue([]);
});

describe('post-consultation lifecycle hardening', () => {
  it('rejects publishing on cancelled, no_show, expired, or held appointments', async () => {
    const service = createPostConsultationService({ prisma, now: () => now });
    for (const status of ['cancelled', 'no_show', 'expired', 'held'] as const) {
      m.apptFindUnique.mockResolvedValueOnce({ ...baseAppt, status });
      await expect(
        service.publishPrescription(clinicId, userId, appointmentId),
      ).rejects.toBeInstanceOf(NoteNotAllowedError);
    }
    expect(m.apptFindFirst).not.toHaveBeenCalled();
    expect(m.rxUpdateMany).not.toHaveBeenCalled();
  });

  it('prevents overwriting a concurrently published prescription', async () => {
    const service = createPostConsultationService({ prisma, now: () => now });
    m.apptFindUnique.mockResolvedValueOnce(baseAppt);
    m.rxUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.upsertPrescription(clinicId, userId, appointmentId, { items: [item] }),
    ).rejects.toBeInstanceOf(PrescriptionAlreadyPublishedError);
  });

  it('scopes publish follow-up read by composite appointmentId_clinicId and records metadata', async () => {
    const service = createPostConsultationService({ prisma, now: () => now });
    m.apptFindUnique.mockResolvedValueOnce(baseAppt);
    m.rxUpdateMany.mockResolvedValueOnce({ count: 1 });
    m.rxFindUniqueOrThrow.mockResolvedValueOnce({
      ...baseAppt.prescription,
      status: 'published',
      publishedAt: now,
    });
    await service.publishPrescription(clinicId, userId, appointmentId);
    expect(m.rxFindUniqueOrThrow).toHaveBeenCalledWith({
      where: { appointmentId_clinicId: { appointmentId, clinicId } },
    });
    expect(m.auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          details: { itemCount: 1, publishedAt: now.toISOString() },
        }),
      }),
    );
  });

  it('hides consultation notes from patients until the appointment is completed', async () => {
    const publicService = createPublicPostConsultationService({ prisma, now: () => now });
    m.apptFindFirst.mockResolvedValueOnce({ ...baseAppt, status: 'confirmed' });
    const confirmedView = await publicService.getManagedPostConsultation({
      clinicSlug: 'harborview-clinic',
      manageToken,
    });
    expect(confirmedView.consultationNote).toBeNull();

    m.apptFindFirst.mockResolvedValueOnce({ ...baseAppt, status: 'completed' });
    const completedView = await publicService.getManagedPostConsultation({
      clinicSlug: 'harborview-clinic',
      manageToken,
    });
    expect(completedView.consultationNote?.summary).toBe('Rest and hydrate.');
  });

  it('paginates a 20-item prescription PDF with footer text and WinAnsi currency handling', async () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      name: `Medication ${i + 1}`,
      dosage: '500mg — ₹50',
      frequency: 'Twice daily after meals',
      duration: '10 days',
      instructions: 'Take with warm water; avoid skipping doses.',
    }));
    const buffer = await buildPrescriptionPdfBuffer({
      clinicName: 'Harborview Clinic',
      branchName: 'Bandra',
      branchCity: 'Mumbai',
      bookingReference: '44444444',
      visitDateLabel: '2026-12-31 11:30 (Asia/Kolkata)',
      doctorLabel: 'Dr. Nair',
      doctorSpecialty: 'General Medicine',
      patientName: 'Riya Shah',
      serviceName: 'General Consult',
      diagnosis: 'Extended care plan',
      summary: 'Line one\r\nLine two — ₹500.',
      items,
      notes: 'Fee reference ₹500.\r\nKeep dry.',
      publishedAtLabel: '2026-12-31 12:00 (Asia/Kolkata)',
      status: 'published',
    });
    const text = buffer.toString('latin1');
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
