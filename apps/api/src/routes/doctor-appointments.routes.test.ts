import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import {
  AppointmentInvalidTransitionError,
  AppointmentNotFoundError,
  AppointmentNotStartedError,
} from '../services/clinic-appointments.helpers';
import { DoctorNotFoundError } from '../services/doctor.service';
import { signAccessToken } from '../services/jwt.service';
import { createDoctorAppointmentsRouter } from './doctor-appointments.routes';

const clinicId = '110e8400-e29b-41d4-a716-446655440000';
const userId = '990e8400-e29b-41d4-a716-446655440000';
const apptId = '770e8400-e29b-41d4-a716-446655440000';

const config = loadConfig({
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-only-refresh-secret-that-is-at-least-32-characters',
});

const doctorToken = () => signAccessToken({ userId, role: 'doctor', clinicId }, config.jwtSecret);
const adminToken = () =>
  signAccessToken({ userId, role: 'clinic_admin', clinicId }, config.jwtSecret);
const platformToken = () =>
  signAccessToken({ userId, role: 'platform_admin', clinicId: null }, config.jwtSecret);

const overviewRes = {
  overview: {
    clinicTimezone: 'Asia/Kolkata',
    todayDate: '2026-06-15',
    todayTotalActive: 2,
    todayConfirmed: 2,
    todayCompleted: 0,
    todayNoShow: 0,
    todayCancelled: 0,
    upcomingConfirmed: 4,
  },
};

const detail = {
  id: apptId,
  bookingReference: '770E8400',
  status: 'confirmed' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  pricePaise: 50000,
  currency: 'INR' as const,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
  doctor: { id: userId, name: 'Dr. Asha', specialty: 'General', slotMinutes: 30 },
  branch: { id: clinicId, name: 'Main', city: 'Bengaluru', address: '12 MG', phone: null },
  service: { id: apptId, name: 'Consult', category: null },
  refundRequired: false,
  refundedPaise: 0,
  reason: null,
  createdAt: '2026-06-14T00:00:00.000Z',
  updatedAt: '2026-06-14T00:00:00.000Z',
  auditHistory: [],
};

const mocks = {
  getOverview: vi.fn(),
  listAppointments: vi.fn(),
  getAppointmentDetail: vi.fn(),
  completeAppointment: vi.fn(),
  markNoShowAppointment: vi.fn(),
  listDoctorClosures: vi.fn(),
};

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/doctor', createDoctorAppointmentsRouter(config, mocks));
  return app;
}

let app: ReturnType<typeof makeApp>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getOverview.mockResolvedValue(overviewRes);
  mocks.listAppointments.mockResolvedValue({
    appointments: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    clinicTimezone: 'Asia/Kolkata',
  });
  mocks.getAppointmentDetail.mockResolvedValue({ appointment: detail });
  mocks.completeAppointment.mockResolvedValue({
    appointment: { ...detail, status: 'completed' as const },
    refundRequired: false,
  });
  mocks.markNoShowAppointment.mockResolvedValue({
    appointment: { ...detail, status: 'no_show' as const },
    refundRequired: false,
  });
  mocks.listDoctorClosures.mockResolvedValue({ closures: [], clinicTimezone: 'Asia/Kolkata' });
  app = makeApp();
});

describe('/doctor appointments & closures routes', () => {
  it('enforces authentication and doctor role authorization', async () => {
    expect((await request(app).get('/doctor/appointments')).status).toBe(401);
    const admin = await adminToken();
    const plat = await platformToken();
    expect(
      (await request(app).get('/doctor/appointments').set('Authorization', `Bearer ${admin}`))
        .status,
    ).toBe(403);
    expect(
      (await request(app).get('/doctor/closures').set('Authorization', `Bearer ${plat}`)).status,
    ).toBe(403);
  });

  it('serves all 6 doctor endpoints scoped to verified JWT claims', async () => {
    const auth = { Authorization: `Bearer ${await doctorToken()}` };
    expect((await request(app).get('/doctor/appointments/overview').set(auth)).status).toBe(200);
    expect(
      (
        await request(app)
          .get('/doctor/appointments?upcomingOnly=true&page=1&pageSize=10')
          .set(auth)
      ).status,
    ).toBe(200);
    expect(mocks.listAppointments).toHaveBeenCalledWith(clinicId, userId, {
      upcomingOnly: true,
      page: 1,
      pageSize: 10,
    });
    expect((await request(app).get(`/doctor/appointments/${apptId}`).set(auth)).status).toBe(200);
    expect(
      (await request(app).post(`/doctor/appointments/${apptId}/complete`).set(auth)).status,
    ).toBe(200);
    expect(
      (await request(app).post(`/doctor/appointments/${apptId}/no-show`).set(auth)).status,
    ).toBe(200);
    expect((await request(app).get('/doctor/closures').set(auth)).status).toBe(200);
  });

  it('rejects client-supplied clinicId/doctorId and maps 404/409 domain errors', async () => {
    const auth = { Authorization: `Bearer ${await doctorToken()}` };
    expect(
      (await request(app).get(`/doctor/appointments?doctorId=${userId}`).set(auth)).status,
    ).toBe(400);
    expect(
      (await request(app).get(`/doctor/appointments?clinicId=${clinicId}`).set(auth)).status,
    ).toBe(400);
    expect((await request(app).get('/doctor/appointments/not-a-uuid').set(auth)).status).toBe(400);

    mocks.getAppointmentDetail.mockRejectedValueOnce(new AppointmentNotFoundError());
    expect((await request(app).get(`/doctor/appointments/${apptId}`).set(auth)).status).toBe(404);
    mocks.getAppointmentDetail.mockRejectedValueOnce(new DoctorNotFoundError());
    expect((await request(app).get(`/doctor/appointments/${apptId}`).set(auth)).body).toEqual({
      error: 'appointment_not_found',
    });
    mocks.completeAppointment.mockRejectedValueOnce(new DoctorNotFoundError());
    expect(
      (await request(app).post(`/doctor/appointments/${apptId}/complete`).set(auth)).body,
    ).toEqual({ error: 'appointment_not_found' });
    mocks.getOverview.mockRejectedValueOnce(new DoctorNotFoundError());
    expect((await request(app).get('/doctor/appointments/overview').set(auth)).body).toEqual({
      error: 'doctor_not_found',
    });
    mocks.listAppointments.mockRejectedValueOnce(new DoctorNotFoundError());
    expect((await request(app).get('/doctor/appointments').set(auth)).body).toEqual({
      error: 'doctor_not_found',
    });
    mocks.listDoctorClosures.mockRejectedValueOnce(new DoctorNotFoundError());
    const closureRes = await request(app).get('/doctor/closures').set(auth);
    expect(closureRes.status).toBe(404);
    expect(closureRes.body).toEqual({ error: 'doctor_not_found' });
    mocks.completeAppointment.mockRejectedValueOnce(new AppointmentNotStartedError());
    expect(
      (await request(app).post(`/doctor/appointments/${apptId}/complete`).set(auth)).status,
    ).toBe(409);
    mocks.markNoShowAppointment.mockRejectedValueOnce(new AppointmentInvalidTransitionError());
    expect(
      (await request(app).post(`/doctor/appointments/${apptId}/no-show`).set(auth)).status,
    ).toBe(409);
  });
});
