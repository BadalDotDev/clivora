import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HoldNotReleasableError, PublicResourceNotFoundError } from '../services/slot-hold.service';
import { createPublicSlotsRouter } from './public-slots.routes';

const mockReleaseTemporaryHold = vi.fn();
const holdId = '880e8400-e29b-41d4-a716-446655440000';
const holdToken = 'a'.repeat(64);

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public',
    createPublicSlotsRouter({
      listPublicSlots: vi.fn(),
      createTemporaryHold: vi.fn(),
      releaseTemporaryHold: mockReleaseTemporaryHold,
    }),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mockReleaseTemporaryHold.mockResolvedValue({ status: 'released' });
  app = createTestApp();
});

describe('POST /public/holds/:holdId/release', () => {
  it('validates holdId and holdToken strictly and releases owned holds', async () => {
    const okRes = await request(app).post(`/public/holds/${holdId}/release`).send({ holdToken });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ status: 'released' });
    expect(mockReleaseTemporaryHold).toHaveBeenCalledWith(holdId, holdToken);

    expect(
      (await request(app).post('/public/holds/not-a-uuid/release').send({ holdToken })).status,
    ).toBe(400);
    expect(
      (await request(app).post(`/public/holds/${holdId}/release`).send({ holdToken: 'short' }))
        .status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post(`/public/holds/${holdId}/release`)
          .send({ holdToken, clinicId: '660e8400-e29b-41d4-a716-446655440000' })
      ).status,
    ).toBe(400);
  });

  it('maps wrong/missing hold tokens to generic 404 and finalized bookings to 409', async () => {
    mockReleaseTemporaryHold.mockRejectedValueOnce(new PublicResourceNotFoundError());
    const notFoundRes = await request(app)
      .post(`/public/holds/${holdId}/release`)
      .send({ holdToken });
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({ error: 'not_found' });

    mockReleaseTemporaryHold.mockRejectedValueOnce(new HoldNotReleasableError());
    const conflictRes = await request(app)
      .post(`/public/holds/${holdId}/release`)
      .send({ holdToken });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body).toEqual({ error: 'hold_not_releasable' });
  });
});
