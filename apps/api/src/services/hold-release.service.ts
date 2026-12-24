import type { ReleasePublicHoldResponse } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { verifyHoldTokenHash } from './hold-token';
import { PublicResourceNotFoundError } from './slot-hold.serialization';

export class HoldNotReleasableError extends Error {
  constructor() {
    super('This booking can no longer be released as a temporary hold.');
    this.name = 'HoldNotReleasableError';
  }
}

type ReleaseHoldParams = {
  prisma: PrismaClient;
  holdId: string;
  holdToken: string;
  now: () => Date;
};

/**
 * Releases a guest's temporary hold after verifying ownership with constant-time hash comparison.
 * Acquires locks in global order (clinic FOR SHARE -> doctor FOR UPDATE) when mutating.
 * Returns identical 404 errors for missing holds and wrong/missing tokens.
 */
export async function releaseTemporaryHoldRecord({
  prisma,
  holdId,
  holdToken,
  now,
}: ReleaseHoldParams): Promise<ReleasePublicHoldResponse> {
  return prisma.$transaction(async (tx) => {
    const initial = await tx.appointment.findUnique({
      where: { id: holdId },
      select: { id: true, clinicId: true, doctorId: true, holdTokenHash: true },
    });

    if (!initial || !verifyHoldTokenHash(holdToken, initial.holdTokenHash)) {
      throw new PublicResourceNotFoundError('Hold not found.');
    }

    // Lock clinic FOR SHARE -> doctor FOR UPDATE to serialize against closures and confirmations.
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "clinics"
      WHERE "id" = ${initial.clinicId}::uuid
      FOR SHARE
    `;
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "doctors"
      WHERE "id" = ${initial.doctorId}::uuid AND "clinic_id" = ${initial.clinicId}::uuid
      FOR UPDATE
    `;

    const current = await tx.appointment.findUnique({
      where: { id_clinicId: { id: initial.id, clinicId: initial.clinicId } },
      select: {
        id: true,
        clinicId: true,
        patientId: true,
        status: true,
        holdExpiresAt: true,
        holdTokenHash: true,
      },
    });

    if (!current || !verifyHoldTokenHash(holdToken, current.holdTokenHash)) {
      throw new PublicResourceNotFoundError('Hold not found.');
    }

    const currentTime = now();

    if (current.status === 'expired') {
      return { status: 'expired' };
    }

    if (current.status === 'cancelled' && current.patientId === null) {
      return { status: 'already_released' };
    }

    if (current.status !== 'held') {
      throw new HoldNotReleasableError();
    }

    if (!current.holdExpiresAt || current.holdExpiresAt <= currentTime) {
      await tx.appointment.updateMany({
        where: { id: current.id, clinicId: current.clinicId, status: 'held' },
        data: { status: 'expired' },
      });
      return { status: 'expired' };
    }

    const updated = await tx.appointment.updateMany({
      where: {
        id: current.id,
        clinicId: current.clinicId,
        status: 'held',
        holdExpiresAt: { gt: currentTime },
      },
      data: {
        status: 'cancelled',
        holdExpiresAt: null,
        reason: 'Released by guest.',
      },
    });

    return { status: updated.count === 1 ? 'released' : 'already_released' };
  });
}
