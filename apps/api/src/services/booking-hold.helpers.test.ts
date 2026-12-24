import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../../generated/prisma/client';
import { upsertClinicGuestPatient } from './booking-hold.helpers';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const patientId = '990e8400-e29b-41d4-a716-446655440000';
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };

describe('upsertClinicGuestPatient', () => {
  it('uses native Prisma upsert scoped by (clinicId, email)', async () => {
    const upsert = vi.fn().mockResolvedValue({ id: patientId });
    const tx = { patient: { upsert } } as unknown as Pick<Prisma.TransactionClient, 'patient'>;

    await expect(upsertClinicGuestPatient(tx, clinicId, patient)).resolves.toEqual({
      id: patientId,
    });
    expect(upsert).toHaveBeenCalledWith({
      where: { clinicId_email: { clinicId, email: patient.email } },
      create: { clinicId, name: patient.name, email: patient.email, phone: patient.phone },
      update: { name: patient.name, phone: patient.phone },
      select: { id: true },
    });
  });

  it('propagates P2002 without running follow-up queries in an aborted transaction', async () => {
    const error = Object.assign(new Error('Unique violation'), { code: 'P2002' });
    const upsert = vi.fn().mockRejectedValue(error);
    const findUnique = vi.fn();
    const update = vi.fn();
    const tx = {
      patient: { upsert, findUnique, update },
    } as unknown as Pick<Prisma.TransactionClient, 'patient'>;

    await expect(upsertClinicGuestPatient(tx, clinicId, patient)).rejects.toBe(error);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
