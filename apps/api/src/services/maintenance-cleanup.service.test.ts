import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import type { PrismaClient } from '../../generated/prisma/client';
import { createMaintenanceRouter } from '../routes/maintenance.routes';
import { createMaintenanceCleanupService } from './maintenance-cleanup.service';

const baseEnv = {
  NODE_ENV: 'test' as const,
  JWT_SECRET: 'access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'refresh-secret-that-is-at-least-32-characters',
};
const maintenanceToken = 'maint-token-that-is-at-least-32-characters';
const now = new Date('2026-12-30T10:00:00.000Z');

function makePrismaMock() {
  return {
    appointment: {
      findMany: vi.fn().mockResolvedValue([{ id: 'appt-1' }]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    emailOtp: {
      findMany: vi.fn().mockResolvedValue([{ id: 'otp-1' }]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    historyOtp: {
      findMany: vi.fn().mockResolvedValue([{ id: 'hotp-1' }]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    passwordResetToken: {
      findMany: vi.fn().mockResolvedValue([{ id: 'rst-1' }]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    invite: {
      findMany: vi.fn().mockResolvedValue([{ id: 'inv-1' }]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    paymentWebhookEvent: {
      findMany: vi.fn().mockResolvedValue([{ id: 'wh-1' }]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    videoConsultation: {
      findMany: vi.fn().mockResolvedValue([{ id: 'vc-1' }]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('createMaintenanceCleanupService', () => {
  it('applies bounded batches, safe retention cutoffs, and idempotent empty runs', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const mock = makePrismaMock();
    const svc = createMaintenanceCleanupService({
      prisma: mock as unknown as PrismaClient,
      batchSize: 1000,
      now: () => now,
    });

    const first = await svc.runCleanup();
    expect(first).toEqual({
      expiredHolds: 1,
      deletedOtps: 1,
      deletedHistoryOtps: 1,
      deletedResetTokens: 1,
      deletedInvites: 1,
      deletedWebhookEvents: 1,
      endedStaleConsultations: 1,
    });
    expect(mock.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 500,
        where: {
          status: 'held',
          OR: [{ holdExpiresAt: null }, { holdExpiresAt: { lte: now } }],
        },
      }),
    );
    expect(mock.invite.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['inv-1'] },
        acceptedAt: null,
        expiresAt: { lte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      },
    });
    expect(mock.paymentWebhookEvent.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['wh-1'] },
        receivedAt: { lte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
      },
    });
    expect(infoSpy).toHaveBeenCalledWith('[maintenance] cleanup_completed', first);

    for (const model of Object.values(mock)) {
      model.findMany.mockResolvedValueOnce([]);
    }
    const second = await svc.runCleanup();
    expect(second).toEqual({
      expiredHolds: 0,
      deletedOtps: 0,
      deletedHistoryOtps: 0,
      deletedResetTokens: 0,
      deletedInvites: 0,
      deletedWebhookEvents: 0,
      endedStaleConsultations: 0,
    });
  });
});

describe('POST /internal/maintenance/cleanup', () => {
  it('fails closed with 503 when MAINTENANCE_TOKEN is not configured', async () => {
    const runCleanup = vi.fn();
    const app = express();
    app.use('/internal/maintenance', createMaintenanceRouter(loadConfig(baseEnv), { runCleanup }));

    const res = await request(app).post('/internal/maintenance/cleanup');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'maintenance_unavailable' });
    expect(runCleanup).not.toHaveBeenCalled();
  });

  it('rejects missing, malformed, or wrong tokens with 401 and returns generic 200 on success', async () => {
    const runCleanup = vi.fn().mockResolvedValue({
      expiredHolds: 7,
      deletedOtps: 3,
      deletedResetTokens: 2,
      deletedInvites: 1,
      deletedWebhookEvents: 5,
      endedStaleConsultations: 2,
    });
    const config = loadConfig({ ...baseEnv, MAINTENANCE_TOKEN: maintenanceToken });
    const app = express();
    app.use('/internal/maintenance', createMaintenanceRouter(config, { runCleanup }));

    for (const header of [undefined, 'Basic abc', 'Bearer ', 'Bearer wrong-token']) {
      const req = request(app).post('/internal/maintenance/cleanup');
      if (header) req.set('Authorization', header);
      const res = await req;
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'unauthorized' });
    }
    expect(runCleanup).not.toHaveBeenCalled();

    const ok = await request(app)
      .post('/internal/maintenance/cleanup')
      .set('Authorization', `Bearer ${maintenanceToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ ok: true });
    expect(runCleanup).toHaveBeenCalledTimes(1);
  });
});
