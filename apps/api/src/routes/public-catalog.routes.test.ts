import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicResourceNotFoundError } from '../services/slot-hold.serialization';
import { createPublicCatalogRouter } from './public-catalog.routes';

const mockSearchPublicClinics = vi.fn();
const mockListPublicClinics = vi.fn();
const mockGetPublicClinicBySlug = vi.fn();

const summary = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  cities: ['Vapi'],
  branchCount: 1,
  doctorCount: 1,
  serviceCount: 1,
};

const detail = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  branches: [],
  services: [],
  doctors: [],
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public',
    createPublicCatalogRouter({
      searchPublicClinics: mockSearchPublicClinics,
      listPublicClinics: mockListPublicClinics,
      getPublicClinicBySlug: mockGetPublicClinicBySlug,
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
  mockSearchPublicClinics.mockResolvedValue({ clinics: [summary], cities: ['Vapi'] });
  mockListPublicClinics.mockResolvedValue([summary]);
  mockGetPublicClinicBySlug.mockResolvedValue(detail);
  app = createTestApp();
});

describe('/public catalog routes', () => {
  it('lists and filters discoverable clinics without authentication', async () => {
    const res = await request(app).get('/public/clinics');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ clinics: [summary], cities: ['Vapi'] });
    expect(mockSearchPublicClinics).toHaveBeenCalledWith({});

    const filteredRes = await request(app).get('/public/clinics?search=sunrise&city=Vapi');
    expect(filteredRes.status).toBe(200);
    expect(mockSearchPublicClinics).toHaveBeenCalledWith({ search: 'sunrise', city: 'Vapi' });
  });

  it('normalizes clinic slug and maps validation/404/500 cleanly', async () => {
    const okRes = await request(app).get('/public/clinics/Sunrise-Health');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ clinic: detail });
    expect(mockGetPublicClinicBySlug).toHaveBeenCalledWith('sunrise-health');

    const badRes = await request(app).get('/public/clinics/bad%20slug!');
    expect(badRes.status).toBe(400);

    mockGetPublicClinicBySlug.mockRejectedValueOnce(new PublicResourceNotFoundError());
    const missingRes = await request(app).get('/public/clinics/unknown-clinic');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body).toEqual({ error: 'not_found' });

    mockGetPublicClinicBySlug.mockRejectedValueOnce(new Error('DB crash'));
    const errRes = await request(app).get('/public/clinics/sunrise-health');
    expect(errRes.status).toBe(500);
    expect(errRes.body).toEqual({ error: 'internal_error' });
  });
});
