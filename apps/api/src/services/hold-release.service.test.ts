import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client';
import { HoldNotReleasableError, releaseTemporaryHoldRecord } from './hold-release.service';
import { generateHoldToken, hashHoldToken } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const now = new Date('2026-06-15T00:05:00.000Z');
const token = generateHoldToken();
const tokenHash = hashHoldToken(token);

const m = {
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
};

const prisma = { $transaction: m.transaction } as unknown as PrismaClient;

beforeEach(() => {
  vi.clearAllMocks();
  m.queryRaw.mockResolvedValue([{ id: clinicId }]);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.transaction.mockImplementation(async (cb) =>
    cb({
      appointment: { findUnique: m.findUnique, updateMany: m.updateMany },
      $queryRaw: m.queryRaw,
    }),
  );
});

describe('releaseTemporaryHoldRecord', () => {
  it('locks clinic FOR SHARE then doctor FOR UPDATE and cancels an active owned hold', async () => {
    const events: string[] = [];
    m.queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join('');
      if (sql.includes('FROM "clinics"'))
        events.push(sql.includes('FOR SHARE') ? 'clinic_share' : 'bad');
      if (sql.includes('FROM "doctors"'))
        events.push(sql.includes('FOR UPDATE') ? 'doctor_update' : 'bad');
      return [{ id: clinicId }];
    });
    m.findUnique
      .mockResolvedValueOnce({ id: holdId, clinicId, doctorId, holdTokenHash: tokenHash })
      .mockResolvedValueOnce({
        id: holdId,
        clinicId,
        patientId: null,
        status: 'held',
        holdExpiresAt: new Date('2026-06-15T00:10:00.000Z'),
        holdTokenHash: tokenHash,
      });

    const result = await releaseTemporaryHoldRecord({
      prisma,
      holdId,
      holdToken: token,
      now: () => now,
    });
    expect(result).toEqual({ status: 'released' });
    expect(events).toEqual(['clinic_share', 'doctor_update']);
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: holdId, clinicId, status: 'held', holdExpiresAt: { gt: now } },
      data: { status: 'cancelled', holdExpiresAt: null, reason: 'Released by guest.' },
    });
  });

  it('returns identical 404 for missing holds, null hashes, and wrong tokens (even on confirmed rows)', async () => {
    m.findUnique.mockResolvedValueOnce(null);
    await expect(
      releaseTemporaryHoldRecord({ prisma, holdId, holdToken: token, now: () => now }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.findUnique.mockResolvedValueOnce({ id: holdId, clinicId, doctorId, holdTokenHash: null });
    await expect(
      releaseTemporaryHoldRecord({ prisma, holdId, holdToken: token, now: () => now }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);

    m.findUnique.mockResolvedValueOnce({
      id: holdId,
      clinicId,
      doctorId,
      holdTokenHash: tokenHash,
    });
    await expect(
      releaseTemporaryHoldRecord({
        prisma,
        holdId,
        holdToken: generateHoldToken(),
        now: () => now,
      }),
    ).rejects.toBeInstanceOf(PublicResourceNotFoundError);
    expect(m.queryRaw).not.toHaveBeenCalled();
  });

  it('handles expired holds and already-released holds idempotently', async () => {
    m.findUnique
      .mockResolvedValueOnce({ id: holdId, clinicId, doctorId, holdTokenHash: tokenHash })
      .mockResolvedValueOnce({
        id: holdId,
        clinicId,
        patientId: null,
        status: 'held',
        holdExpiresAt: new Date('2026-06-15T00:05:00.000Z'),
        holdTokenHash: tokenHash,
      });
    await expect(
      releaseTemporaryHoldRecord({ prisma, holdId, holdToken: token, now: () => now }),
    ).resolves.toEqual({ status: 'expired' });
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { id: holdId, clinicId, status: 'held' },
      data: { status: 'expired' },
    });

    m.updateMany.mockClear();
    m.findUnique
      .mockResolvedValueOnce({ id: holdId, clinicId, doctorId, holdTokenHash: tokenHash })
      .mockResolvedValueOnce({
        id: holdId,
        clinicId,
        patientId: null,
        status: 'cancelled',
        holdExpiresAt: null,
        holdTokenHash: tokenHash,
      });
    await expect(
      releaseTemporaryHoldRecord({ prisma, holdId, holdToken: token, now: () => now }),
    ).resolves.toEqual({ status: 'already_released' });
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it('rejects releasing confirmed bookings when token matches', async () => {
    m.findUnique
      .mockResolvedValueOnce({ id: holdId, clinicId, doctorId, holdTokenHash: tokenHash })
      .mockResolvedValueOnce({
        id: holdId,
        clinicId,
        patientId: '990e8400-e29b-41d4-a716-446655440000',
        status: 'confirmed',
        holdExpiresAt: null,
        holdTokenHash: tokenHash,
      });
    await expect(
      releaseTemporaryHoldRecord({ prisma, holdId, holdToken: token, now: () => now }),
    ).rejects.toBeInstanceOf(HoldNotReleasableError);
    expect(m.updateMany).not.toHaveBeenCalled();
  });
});
