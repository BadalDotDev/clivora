import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRazorpayClient,
  RazorpayConfigurationError,
  RazorpayInvalidPaymentIdError,
  RazorpayInvalidResponseError,
} from './razorpay-client';

const keyId = 'rzp_test_1234567890';
const keySecret = 'test-only-razorpay-secret';
const paymentId = 'pay_test_001';

afterEach(() => {
  vi.useRealTimers();
});

describe('createRazorpayClient.fetchPayment', () => {
  it('retrieves and normalizes payment details using GET and Basic auth, trimming paymentId', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: paymentId,
          order_id: 'order_test_001',
          amount: 50000,
          currency: 'INR',
          status: 'authorized',
          email: 'ignored@clivora.test',
        }),
        { status: 200 },
      ),
    );
    const client = createRazorpayClient({ keyId: `  ${keyId}  `, keySecret }, fetchMock);
    const payment = await client.fetchPayment(`  ${paymentId}  `);

    expect(payment).toEqual({
      id: paymentId,
      orderId: 'order_test_001',
      amountPaise: 50000,
      currency: 'INR',
      status: 'authorized',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.razorpay.com/v1/payments/${paymentId}`);
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({
      authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`,
    });
    expect(init.body).toBeUndefined();
  });

  it('rejects missing credentials, live keys, and invalid payment IDs before calling fetch', async () => {
    const fetchMock = vi.fn();
    for (const badConfig of [
      { keyId: undefined, keySecret },
      { keyId, keySecret: '   ' },
      { keyId: 'rzp_live_1234567890', keySecret },
    ]) {
      await expect(
        createRazorpayClient(badConfig, fetchMock).fetchPayment(paymentId),
      ).rejects.toBeInstanceOf(RazorpayConfigurationError);
    }

    const client = createRazorpayClient({ keyId, keySecret }, fetchMock);
    for (const badId of ['', '   ', 'pay|bad', 'pay/../other', 'pay?x=1', 'a'.repeat(129)]) {
      await expect(client.fetchPayment(badId)).rejects.toBeInstanceOf(
        RazorpayInvalidPaymentIdError,
      );
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects malformed bodies, missing order_id, non-INR currency, invalid amount, or ID mismatch', async () => {
    const valid = {
      id: paymentId,
      order_id: 'order_1',
      amount: 50000,
      currency: 'INR',
      status: 'captured',
    };
    for (const payload of [
      null,
      { ...valid, id: 'pay_other' },
      { ...valid, order_id: null },
      { ...valid, order_id: '' },
      { ...valid, currency: 'USD' },
      { ...valid, amount: -1 },
      { ...valid, amount: 12.5 },
      { ...valid, status: '' },
    ]) {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }));
      await expect(
        createRazorpayClient({ keyId, keySecret }, fetchMock).fetchPayment(paymentId),
      ).rejects.toBeInstanceOf(RazorpayInvalidResponseError);
    }

    const htmlFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>502</html>', { status: 200 }));
    await expect(
      createRazorpayClient({ keyId, keySecret }, htmlFetch).fetchPayment(paymentId),
    ).rejects.toBeInstanceOf(RazorpayInvalidResponseError);
  });

  it('sanitizes HTTP and network errors and aborts on fetch or body timeout', async () => {
    const httpFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(`secret ${keySecret}`, { status: 404 }));
    await expect(
      createRazorpayClient({ keyId, keySecret }, httpFetch).fetchPayment(paymentId),
    ).rejects.toMatchObject({
      name: 'RazorpayHttpError',
      message: 'Razorpay payment request failed with status 404.',
    });

    const netFetch = vi.fn().mockRejectedValueOnce(new Error(`failed ${keySecret}`));
    await expect(
      createRazorpayClient({ keyId, keySecret }, netFetch).fetchPayment(paymentId),
    ).rejects.toMatchObject({
      name: 'RazorpayNetworkError',
      message: 'Razorpay payment request failed due to a network error.',
    });

    const bodyReadFailFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: () => Promise.reject(new Error(`stream reset ${keySecret}`)),
    } as unknown as Response);
    await expect(
      createRazorpayClient({ keyId, keySecret }, bodyReadFailFetch).fetchPayment(paymentId),
    ).rejects.toMatchObject({
      name: 'RazorpayNetworkError',
      message: 'Razorpay payment request failed due to a network error.',
    });

    vi.useFakeTimers();
    const slowFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });
    const fetchPending = createRazorpayClient({ keyId, keySecret }, slowFetch).fetchPayment(
      paymentId,
    );
    const fetchExpect = expect(fetchPending).rejects.toMatchObject({
      name: 'RazorpayTimeoutError',
      message: 'Razorpay payment request timed out.',
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await fetchExpect;

    const stalledBodyFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) =>
      Promise.resolve({
        ok: true,
        json: () =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }),
      } as unknown as Response),
    );
    const bodyPending = createRazorpayClient({ keyId, keySecret }, stalledBodyFetch).fetchPayment(
      paymentId,
    );
    const bodyExpect = expect(bodyPending).rejects.toMatchObject({
      name: 'RazorpayTimeoutError',
      message: 'Razorpay payment request timed out.',
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await bodyExpect;
  });
});
