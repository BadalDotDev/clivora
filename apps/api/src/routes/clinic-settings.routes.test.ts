import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/enums';
import { loadConfig } from '../config';
import { ClinicNotFoundError } from '../services/clinic.service';

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  getClinicSettings: vi.fn(),
  updateClinicSettings: vi.fn(),
}));

vi.mock('../services/jwt.service', () => ({ verifyAccessToken: mocks.verifyAccessToken }));

import { createClinicSettingsRouter } from './clinic-settings.routes';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const clinicId = '660e8400-e29b-41d4-a716-446655440000';
const otherClinicId = '770e8400-e29b-41d4-a716-446655440000';

const clinicResponse = {
  id: clinicId,
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-23T12:00:00.000Z',
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/clinic/settings',
    createClinicSettingsRouter(config, {
      getClinicSettings: mocks.getClinicSettings,
      updateClinicSettings: mocks.updateClinicSettings,
    }),
  );
  const onError: ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);
  return app;
}

function patchSettings(body: object) {
  return request(app)
    .patch('/clinic/settings')
    .set('Authorization', 'Bearer valid-token')
    .send(body);
}

function getSettings() {
  return request(app).get('/clinic/settings').set('Authorization', 'Bearer valid-token');
}

function authenticateAs(role: UserRole, authClinicId: string | null = clinicId) {
  mocks.verifyAccessToken.mockResolvedValue({
    userId: '550e8400-e29b-41d4-a716-446655440000',
    role,
    clinicId: authClinicId,
  });
}

let app: ReturnType<typeof createTestApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getClinicSettings.mockResolvedValue(clinicResponse);
  mocks.updateClinicSettings.mockResolvedValue(clinicResponse);
  app = createTestApp();
});

describe('/clinic/settings', () => {
  it('rejects unauthenticated requests on GET and PATCH', async () => {
    expect((await request(app).get('/clinic/settings')).status).toBe(401);
    expect((await request(app).patch('/clinic/settings').send({ name: 'New' })).status).toBe(401);
    expect(mocks.getClinicSettings).not.toHaveBeenCalled();
    expect(mocks.updateClinicSettings).not.toHaveBeenCalled();
  });

  it.each([
    { role: UserRole.doctor, authClinicId: clinicId },
    { role: UserRole.platform_admin, authClinicId: clinicId },
    { role: UserRole.clinic_admin, authClinicId: null },
  ])('rejects $role (clinicId=$authClinicId) with 403', async ({ role, authClinicId }) => {
    authenticateAs(role, authClinicId);

    const getRes = await getSettings();
    const patchRes = await patchSettings({ name: 'Updated' });

    expect(getRes.status).toBe(403);
    expect(patchRes.status).toBe(403);
    expect(mocks.getClinicSettings).not.toHaveBeenCalled();
    expect(mocks.updateClinicSettings).not.toHaveBeenCalled();
  });

  it('returns settings for the authenticated clinic on GET and maps 404', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const res = await getSettings();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinic: clinicResponse });
    expect(mocks.getClinicSettings).toHaveBeenCalledWith(clinicId);

    mocks.getClinicSettings.mockRejectedValueOnce(new ClinicNotFoundError());
    const missingRes = await getSettings();
    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toEqual({ error: 'clinic_not_found' });
  });

  it('updates allowed settings using authenticated clinicId only', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    const updated = { ...clinicResponse, name: 'Sunrise Care', cancellationHours: 12 };
    mocks.updateClinicSettings.mockResolvedValueOnce(updated);

    const res = await patchSettings({ name: '  Sunrise Care  ', cancellationHours: 12 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinic: updated });
    expect(mocks.updateClinicSettings).toHaveBeenCalledWith(clinicId, {
      name: 'Sunrise Care',
      cancellationHours: 12,
    });
  });

  it('rejects empty patches with _form details and blocks slug/tenant/demo overrides', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);

    const emptyRes = await patchSettings({});
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error).toBe('validation_error');
    expect(emptyRes.body.details._form).toEqual(['At least one field must be provided.']);

    for (const body of [
      { slug: 'hacked-slug' },
      { clinicId: otherClinicId },
      { id: otherClinicId },
      { isDemo: false },
    ]) {
      const res = await patchSettings(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('validation_error');
    }
    expect(mocks.updateClinicSettings).not.toHaveBeenCalled();
  });

  it('maps missing clinic to 404, validates field errors, and sanitizes 500s on GET/PATCH', async () => {
    authenticateAs(UserRole.clinic_admin, clinicId);
    const invalidRes = await patchSettings({ timezone: 'Not/A_Zone', cancellationHours: -1 });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error).toBe('validation_error');
    expect(invalidRes.body.details.timezone).toBeTruthy();
    expect(invalidRes.body.details.cancellationHours).toBeTruthy();

    mocks.getClinicSettings.mockRejectedValueOnce(new Error('DB secret failure'));
    const getErr = await getSettings();
    expect(getErr.status).toBe(500);
    expect(getErr.body).toEqual({ error: 'internal_error' });

    mocks.updateClinicSettings.mockRejectedValueOnce(new ClinicNotFoundError());
    const notFoundRes = await patchSettings({ name: 'Sunrise Care' });
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body).toEqual({ error: 'clinic_not_found' });

    mocks.updateClinicSettings.mockRejectedValueOnce(new Error('DB secret failure'));
    const errRes = await patchSettings({ name: 'Sunrise Care' });
    expect(errRes.status).toBe(500);
    expect(errRes.body).toEqual({ error: 'internal_error' });
  });
});
