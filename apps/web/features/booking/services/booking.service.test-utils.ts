export const bookingTestIds = {
  branchId: '110e8400-e29b-41d4-a716-446655440000',
  doctorId: '330e8400-e29b-41d4-a716-446655440000',
  serviceId: 'aa0e8400-e29b-41d4-a716-446655440000',
  holdId: '880e8400-e29b-41d4-a716-446655440000',
};

export const bookingTestToken = 'a'.repeat(64);

export const bookingTestPatient = {
  name: 'Asha Rao',
  email: 'asha@clivora.test',
  phone: '+91 9876543210',
};

export const bookingTestClinicSummary = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  paymentMode: 'pay_at_clinic' as const,
  isDemo: true,
  cities: ['Mumbai'],
  branchCount: 1,
  doctorCount: 1,
  serviceCount: 1,
};

export const bookingTestClinicDetail = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic' as const,
  isDemo: true,
  branches: [],
  services: [],
  doctors: [],
};

export const bookingTestSlotsResponse = {
  clinicTimezone: 'Asia/Kolkata',
  slotMinutes: 30,
  bufferMinutes: 0,
  slots: [],
};

export const bookingTestHold = {
  id: bookingTestIds.holdId,
  doctorId: bookingTestIds.doctorId,
  branchId: bookingTestIds.branchId,
  serviceId: bookingTestIds.serviceId,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  status: 'held' as const,
  holdExpiresAt: '2026-06-15T00:10:00.000Z',
  pricePaise: 50000,
  paymentMode: 'pay_at_clinic' as const,
};

export const bookingTestConfirmedBooking = {
  appointmentId: bookingTestIds.holdId,
  status: 'confirmed' as const,
  branchId: bookingTestIds.branchId,
  doctorId: bookingTestIds.doctorId,
  serviceId: bookingTestIds.serviceId,
  visitType: 'in_clinic' as const,
  startsAt: bookingTestHold.startsAt,
  endsAt: bookingTestHold.endsAt,
  pricePaise: 50000,
  currency: 'INR' as const,
  paymentMode: 'pay_at_clinic' as const,
  paymentStatus: 'due_at_clinic' as const,
  manageToken: bookingTestToken,
};

export function createJsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
