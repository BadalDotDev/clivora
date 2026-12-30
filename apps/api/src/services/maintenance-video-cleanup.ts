import { VIDEO_JOIN_LATE_GRACE_MINUTES } from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';

const STALE_VIDEO_MS = VIDEO_JOIN_LATE_GRACE_MINUTES * 60_000;

export async function cleanupStaleVideoConsultations(
  prisma: PrismaClient,
  currentTime: Date,
  limit: number,
): Promise<number> {
  const endsAtCutoff = new Date(currentTime.getTime() - STALE_VIDEO_MS);
  const stale = await prisma.videoConsultation.findMany({
    where: {
      status: { in: ['scheduled', 'live'] },
      appointment: { endsAt: { lte: endsAtCutoff } },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: limit,
    select: { id: true },
  });
  if (stale.length === 0) return 0;
  const updated = await prisma.videoConsultation.updateMany({
    where: {
      id: { in: stale.map((row) => row.id) },
      status: { in: ['scheduled', 'live'] },
      appointment: { endsAt: { lte: endsAtCutoff } },
    },
    data: { status: 'ended', endedAt: currentTime },
  });
  return updated.count;
}
