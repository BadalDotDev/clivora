import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

export type SlotHoldDbFixture = {
  prisma: PrismaClient;
  clinicSlug: string;
  clinicId: string;
  branchAId: string;
  branchBId: string;
  doctorId: string;
  userId: string;
  serviceId: string;
  patientId: string;
};

export async function setupSlotHoldDbFixture(connectionString: string): Promise<SlotHoldDbFixture> {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const clinicSlug = `test-clinic-${randomUUID().slice(0, 8)}`;
  const clinic = await prisma.clinic.create({
    data: {
      name: 'Concurrency Clinic',
      slug: clinicSlug,
      timezone: 'Asia/Kolkata',
      minNoticeHours: 0,
    },
  });
  const clinicId = clinic.id;
  const [bA, bB, user, service, patient] = await Promise.all([
    prisma.branch.create({ data: { clinicId, name: 'Branch A', address: 'A', city: 'BLR' } }),
    prisma.branch.create({ data: { clinicId, name: 'Branch B', address: 'B', city: 'BLR' } }),
    prisma.user.create({
      data: {
        clinicId,
        role: 'doctor',
        email: `${clinicSlug}@clivora.test`,
        passwordHash: 'hash',
      },
    }),
    prisma.service.create({
      data: { clinicId, name: 'Consult', allowedVisitTypes: ['in_clinic'] },
    }),
    prisma.patient.create({
      data: { clinicId, name: 'Test', email: `p-${clinicSlug}@clivora.test`, phone: '000' },
    }),
  ]);
  const doctor = await prisma.doctor.create({
    data: { clinicId, userId: user.id, specialty: 'General', slotMinutes: 30, bufferMinutes: 0 },
  });
  await prisma.doctorBranch.createMany({
    data: [
      { clinicId, doctorId: doctor.id, branchId: bA.id },
      { clinicId, doctorId: doctor.id, branchId: bB.id },
    ],
  });
  await prisma.doctorService.create({
    data: {
      clinicId,
      doctorId: doctor.id,
      serviceId: service.id,
      pricePaise: 50000,
      visitTypes: ['in_clinic'],
    },
  });
  await prisma.availabilityRule.createMany({
    data: [
      {
        clinicId,
        doctorId: doctor.id,
        branchId: bA.id,
        weekday: 1,
        startTime: new Date('1970-01-01T09:00:00Z'),
        endTime: new Date('1970-01-01T11:00:00Z'),
      },
      {
        clinicId,
        doctorId: doctor.id,
        branchId: bB.id,
        weekday: 1,
        startTime: new Date('1970-01-01T11:00:00Z'),
        endTime: new Date('1970-01-01T12:00:00Z'),
      },
    ],
  });

  return {
    prisma,
    clinicSlug,
    clinicId,
    branchAId: bA.id,
    branchBId: bB.id,
    doctorId: doctor.id,
    userId: user.id,
    serviceId: service.id,
    patientId: patient.id,
  };
}

export async function cleanupSlotHoldDbFixture(fixture: SlotHoldDbFixture | undefined) {
  if (!fixture) return;
  const { prisma, clinicId } = fixture;
  await prisma.videoConsultation.deleteMany({ where: { clinicId } });
  await prisma.payment.deleteMany({ where: { clinicId } });
  await prisma.emailOtp.deleteMany({ where: { clinicId } });
  await prisma.auditLog.deleteMany({ where: { clinicId } });
  await prisma.appointment.deleteMany({ where: { clinicId } });
  await prisma.availabilityRule.deleteMany({ where: { clinicId } });
  await prisma.doctorBranch.deleteMany({ where: { clinicId } });
  await prisma.doctorService.deleteMany({ where: { clinicId } });
  await prisma.service.deleteMany({ where: { clinicId } });
  await prisma.doctor.deleteMany({ where: { clinicId } });
  await prisma.patient.deleteMany({ where: { clinicId } });
  await prisma.branch.deleteMany({ where: { clinicId } });
  await prisma.user.deleteMany({ where: { clinicId } });
  await prisma.clinic.deleteMany({ where: { id: clinicId } });
  await prisma.$disconnect();
}
