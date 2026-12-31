import type { PrismaClient } from '../../generated/prisma/client';

export async function cleanupExpiredHistoryOtps(
  prisma: PrismaClient,
  artifactCutoff: Date,
  limit: number,
): Promise<number> {
  const stale = await prisma.historyOtp.findMany({
    where: { expiresAt: { lte: artifactCutoff } },
    orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
    take: limit,
    select: { id: true },
  });
  if (stale.length === 0) return 0;
  const deleted = await prisma.historyOtp.deleteMany({
    where: {
      id: { in: stale.map((row) => row.id) },
      expiresAt: { lte: artifactCutoff },
    },
  });
  return deleted.count;
}
