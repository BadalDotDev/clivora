import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { createBookingHistoryService } from '../services/booking-history.service';
import {
  FeedbackAlreadySubmittedError,
  HistoryOtpInvalidError,
  PrescriptionNotFoundError,
} from '../services/post-consultation.helpers';
import type { createPublicPostConsultationService } from '../services/public-post-consultation.service';
import { createPublicPostConsultationRouter } from './public-post-consultation.routes';

const validToken = 'a'.repeat(64);
const postService = {
  getManagedPostConsultation: vi.fn(),
  getManagedPrescriptionPdf: vi.fn(),
  submitFeedback: vi.fn(),
};
const historyService = {
  requestHistoryOtp: vi.fn(),
  verifyHistoryOtp: vi.fn(),
};

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public/bookings',
    createPublicPostConsultationRouter(
      postService as unknown as ReturnType<typeof createPublicPostConsultationService>,
      historyService as unknown as ReturnType<typeof createBookingHistoryService>,
    ),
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
  app = createTestApp();
});

describe('public post-consultation routes', () => {
  it('sets Cache-Control: no-store on sensitive JSON and PDF responses', async () => {
    postService.getManagedPostConsultation.mockResolvedValueOnce({
      consultationNote: null,
      prescription: null,
      feedback: null,
      followUp: null,
    });
    const jsonRes = await request(app)
      .post('/public/bookings/manage/post-consultation')
      .send({ clinicSlug: 'harborview', manageToken: validToken });
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers['cache-control']).toBe('no-store');

    const pdfBytes = Buffer.from('%PDF-1.3 fake pdf');
    postService.getManagedPrescriptionPdf.mockResolvedValueOnce({
      bookingReference: 'ABCDEF12',
      buffer: pdfBytes,
    });
    const pdfRes = await request(app)
      .post('/public/bookings/manage/prescription/pdf')
      .send({ clinicSlug: 'harborview', manageToken: validToken });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['cache-control']).toBe('no-store');
    expect(pdfRes.headers['x-content-type-options']).toBe('nosniff');
    expect(pdfRes.headers['content-length']).toBe(String(pdfBytes.length));
    expect(pdfRes.headers['content-disposition']).toBe(
      'attachment; filename="prescription-ABCDEF12.pdf"',
    );
  });

  it('maps draft Rx 404, duplicate feedback 409, and history OTP 202/401', async () => {
    postService.getManagedPrescriptionPdf.mockRejectedValueOnce(new PrescriptionNotFoundError());
    const rxRes = await request(app)
      .post('/public/bookings/manage/prescription/pdf')
      .send({ clinicSlug: 'harborview', manageToken: validToken });
    expect(rxRes.status).toBe(404);

    postService.submitFeedback.mockRejectedValueOnce(new FeedbackAlreadySubmittedError());
    const fbRes = await request(app)
      .post('/public/bookings/manage/feedback')
      .send({ clinicSlug: 'harborview', manageToken: validToken, rating: 5 });
    expect(fbRes.status).toBe(409);
    expect(fbRes.body).toEqual({ error: 'feedback_already_submitted' });

    historyService.requestHistoryOtp.mockResolvedValueOnce({ accepted: true });
    const reqRes = await request(app)
      .post('/public/bookings/history/request')
      .send({ clinicSlug: 'harborview', email: 'patient@example.com' });
    expect(reqRes.status).toBe(202);
    expect(reqRes.headers['cache-control']).toBe('no-store');

    historyService.verifyHistoryOtp.mockRejectedValueOnce(new HistoryOtpInvalidError());
    const verRes = await request(app)
      .post('/public/bookings/history/verify')
      .send({ clinicSlug: 'harborview', email: 'patient@example.com', code: '000000' });
    expect(verRes.status).toBe(401);
    expect(verRes.headers['cache-control']).toBe('no-store');
  });

  it('enforces per-clinic/email rate limit across rotating IPs on history OTP request', async () => {
    historyService.requestHistoryOtp.mockResolvedValue({ accepted: true });
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/public/bookings/history/request')
        .set('cf-connecting-ip', `198.51.100.${i + 1}`)
        .send({ clinicSlug: 'harborview', email: 'bomb@example.com' });
      expect(res.status).toBe(202);
    }
    const blocked = await request(app)
      .post('/public/bookings/history/request')
      .set('cf-connecting-ip', '198.51.100.99')
      .send({ clinicSlug: 'harborview', email: 'bomb@example.com' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('too_many_requests');
  });
});
