import type { PrismaClient } from '../../generated/prisma/client';
import { cleanupExpiredHistoryOtps } from './maintenance-history-otp-cleanup';
import { cleanupStaleVideoConsultations } from './maintenance-video-cleanup';

const DEFAULT_BATCH_SIZE = 200;
const MAX_BATCH_SIZE = 500;
const ARTIFACT_RETENTION_MS = 24 * 60 * 60 * 1000;
const WEBHOOK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export type MaintenanceCleanupCounts = {
  expiredHolds: number;
  deletedOtps: number;
  deletedHistoryOtps: number;
  deletedResetTokens: number;
  deletedInvites: number;
  deletedWebhookEvents: number;
  endedStaleConsultations: number;
};

type MaintenanceCleanupDependencies = {
  prisma: PrismaClient;
  batchSize?: number;
  now?: () => Date;
};

function clampBatchSize(raw: number | undefined): number {
  if (raw === undefined || !Number.isInteger(raw)) return DEFAULT_BATCH_SIZE;
  return Math.min(Math.max(raw, 1), MAX_BATCH_SIZE);
}

/**
 * Runs idempotent, bounded-batch cleanup for expired holds and stale security artifacts.
 * Designed for external scheduling (e.g., GitHub Actions cron) because Render Free sleeps.
 * Does not hold long-running transactions and preserves active/accepted/recent records.
 */
export function createMaintenanceCleanupService({
  prisma,
  batchSize,
  now = () => new Date(),
}: MaintenanceCleanupDependencies) {
  const limit = clampBatchSize(batchSize);

  return {
    async runCleanup(): Promise<MaintenanceCleanupCounts> {
      const currentTime = now();
      const artifactCutoff = new Date(currentTime.getTime() - ARTIFACT_RETENTION_MS);
      const webhookCutoff = new Date(currentTime.getTime() - WEBHOOK_RETENTION_MS);

      const staleHolds = await prisma.appointment.findMany({
        where: {
          status: 'held',
          OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: currentTime } }],
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true },
      });
      const expiredHolds =
        staleHolds.length === 0
          ? 0
          : (
              await prisma.appointment.updateMany({
                where: {
                  id: { in: staleHolds.map((row) => row.id) },
                  status: 'held',
                  OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: currentTime } }],
                },
                data: { status: 'expired' },
              })
            ).count;

      const staleOtps = await prisma.emailOtp.findMany({
        where: { expiresAt: { lte: artifactCutoff } },
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true },
      });
      const deletedOtps =
        staleOtps.length === 0
          ? 0
          : (
              await prisma.emailOtp.deleteMany({
                where: {
                  id: { in: staleOtps.map((row) => row.id) },
                  expiresAt: { lte: artifactCutoff },
                },
              })
            ).count;

      const staleResetTokens = await prisma.passwordResetToken.findMany({
        where: { expiresAt: { lte: artifactCutoff } },
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true },
      });
      const deletedResetTokens =
        staleResetTokens.length === 0
          ? 0
          : (
              await prisma.passwordResetToken.deleteMany({
                where: {
                  id: { in: staleResetTokens.map((row) => row.id) },
                  expiresAt: { lte: artifactCutoff },
                },
              })
            ).count;

      const staleInvites = await prisma.invite.findMany({
        where: { acceptedAt: null, expiresAt: { lte: artifactCutoff } },
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true },
      });
      const deletedInvites =
        staleInvites.length === 0
          ? 0
          : (
              await prisma.invite.deleteMany({
                where: {
                  id: { in: staleInvites.map((row) => row.id) },
                  acceptedAt: null,
                  expiresAt: { lte: artifactCutoff },
                },
              })
            ).count;

      const staleWebhooks = await prisma.paymentWebhookEvent.findMany({
        where: { receivedAt: { lte: webhookCutoff } },
        orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true },
      });
      const deletedWebhookEvents =
        staleWebhooks.length === 0
          ? 0
          : (
              await prisma.paymentWebhookEvent.deleteMany({
                where: {
                  id: { in: staleWebhooks.map((row) => row.id) },
                  receivedAt: { lte: webhookCutoff },
                },
              })
            ).count;

      const deletedHistoryOtps = await cleanupExpiredHistoryOtps(prisma, artifactCutoff, limit);
      const endedStaleConsultations = await cleanupStaleVideoConsultations(
        prisma,
        currentTime,
        limit,
      );
      const counts: MaintenanceCleanupCounts = {
        expiredHolds,
        deletedOtps,
        deletedHistoryOtps,
        deletedResetTokens,
        deletedInvites,
        deletedWebhookEvents,
        endedStaleConsultations,
      };
      console.info('[maintenance] cleanup_completed', counts);
      return counts;
    },
  };
}
