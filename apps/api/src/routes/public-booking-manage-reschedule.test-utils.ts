import express from 'express';
import { vi } from 'vitest';
import { createPublicBookingManageRouter } from './public-booking-manage.routes';

export const validToken = 'a1b2c3d4'.repeat(8);
export const expectedStartsAt = '2026-06-15T10:00:00.000Z';
export const newStartsAt = '2026-06-15T11:00:00.000Z';

export const slotsResponse = {
  clinicTimezone: 'Asia/Kolkata',
  slotMinutes: 30,
  bufferMinutes: 0,
  slots: [
    {
      startsAt: newStartsAt,
      endsAt: '2026-06-15T11:30:00.000Z',
      localDate: '2026-06-15',
      localStartTime: '16:30',
      localEndTime: '17:00',
    },
  ],
};

export const rescheduleResponse = {
  appointment: {
    bookingReference: '770E8400',
    status: 'confirmed' as const,
    paymentStatus: 'paid' as const,
    paymentMode: 'online_test' as const,
    pricePaise: 50000,
    currency: 'INR' as const,
    visitType: 'in_clinic' as const,
    startsAt: newStartsAt,
    endsAt: '2026-06-15T11:30:00.000Z',
    clinic: {
      name: 'Sunrise Health',
      slug: 'sunrise-health',
      timezone: 'Asia/Kolkata',
      cancellationHours: 24,
      isDemo: true,
    },
    branch: { name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    service: { name: 'General Consultation', category: 'Primary Care' },
    doctor: { name: 'Dr. Asha', specialty: 'General Medicine', slotMinutes: 30 },
  },
  rescheduled: true,
};

export const routeMocks = {
  lookup: vi.fn(),
  cancel: vi.fn(),
  rescheduleSlots: vi.fn(),
  reschedule: vi.fn(),
};

export function createRescheduleTestApp() {
  const app = express();
  app.use(express.json());
  app.use(
    '/public/bookings',
    createPublicBookingManageRouter({
      lookupBookingByManageToken: routeMocks.lookup,
      cancelBookingByManageToken: routeMocks.cancel,
      listRescheduleSlots: routeMocks.rescheduleSlots,
      rescheduleBookingByManageToken: routeMocks.reschedule,
    }),
  );
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      void err;
      res.status(500).json({ error: 'internal_error' });
    },
  );
  return app;
}
