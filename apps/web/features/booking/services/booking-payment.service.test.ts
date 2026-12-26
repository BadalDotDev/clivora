import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBookingPaymentOrder, verifyBookingPayment } from './booking-payment.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

const holdId = '880e8400-e29b-41d4-a716-446655440000';
const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const serviceId = 'aa0e8400-e29b-41d4-a716-446655440000';
const token = 'a'.repeat(64);
const signature = 'b'.repeat(64);
const patient = { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' };
const orderResponse = {
  orderId: 'order_WebTest1',
  provider: 'razorpay' as const,
  amountPaise: 50000,
  currency: 'INR' as const,
  keyId: 'rzp_test_WebKey1',
};
const verifiedBooking = {
  appointmentId: holdId,
  status: 'confirmed' as const,
  branchId,
  doctorId,
  serviceId,
  visitType: 'in_clinic' as const,
  startsAt: '2026-06-15T04:00:00.000Z',
  endsAt: '2026-06-15T04:30:00.000Z',
  pricePaise: 50000,
  currency: 'INR' as const,
  paymentMode: 'online_test' as const,
  paymentStatus: 'paid' as const,
};
const verifyInput = {
  clinicSlug: 'sunrise-health',
  holdId,
  holdToken: token,
  razorpayOrderId: 'order_WebTest1',
  razorpayPaymentId: 'pay_WebTest1',
  razorpaySignature: signature,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('booking-payment.service', () => {
  it('creates an order and verifies initial and repeat confirmations with credentials omit', async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(orderResponse))
      .mockResolvedValueOnce(
        jsonResponse({
          booking: { ...verifiedBooking, manageToken: token },
          alreadyConfirmed: false,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ booking: verifiedBooking, alreadyConfirmed: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createBookingPaymentOrder(
        { clinicSlug: 'Sunrise-Health', holdId, holdToken: token, patient },
        controller.signal,
      ),
    ).resolves.toEqual(orderResponse);

    const first = await verifyBookingPayment(verifyInput, controller.signal);
    expect(first.alreadyConfirmed).toBe(false);
    expect(first.booking.manageToken).toBe(token);

    const repeat = await verifyBookingPayment(verifyInput, controller.signal);
    expect(repeat.alreadyConfirmed).toBe(true);
    expect(repeat.booking.manageToken).toBeUndefined();

    const calls = fetchMock.mock.calls as Array<[string, RequestInit]>;
    expect(calls[0]?.[0]).toMatch(/\/public\/bookings\/payment\/order$/);
    expect(calls[1]?.[0]).toMatch(/\/public\/bookings\/payment\/verify$/);
    for (const [, init] of calls) {
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('omit');
      expect(init.signal).toBe(controller.signal);
      expect(new Headers(init.headers).get('Authorization')).toBeNull();
    }
  });

  it('rejects client-supplied amount/status and invalid response payloads', async () => {
    const tamperedOrder = {
      clinicSlug: 'sunrise-health',
      holdId,
      holdToken: token,
      patient,
      amountPaise: 100,
    } as unknown as Parameters<typeof createBookingPaymentOrder>[0];
    const tamperedVerify = {
      ...verifyInput,
      paymentStatus: 'paid',
      amountPaise: 100,
    } as unknown as Parameters<typeof verifyBookingPayment>[0];

    await expect(createBookingPaymentOrder(tamperedOrder)).rejects.toThrow();
    await expect(verifyBookingPayment(tamperedVerify)).rejects.toThrow();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ ...orderResponse, keyId: 'rzp_live_Blocked' }))
      .mockResolvedValueOnce(
        jsonResponse({
          booking: { ...verifiedBooking, manageToken: token },
          alreadyConfirmed: true,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ booking: verifiedBooking, alreadyConfirmed: false }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createBookingPaymentOrder({
        clinicSlug: 'sunrise-health',
        holdId,
        holdToken: token,
        patient,
      }),
    ).rejects.toThrow();
    await expect(verifyBookingPayment(verifyInput)).rejects.toThrow();
    await expect(verifyBookingPayment(verifyInput)).rejects.toThrow();
  });
});
