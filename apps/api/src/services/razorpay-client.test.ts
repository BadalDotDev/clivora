import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRazorpayClient,
  RazorpayConfigurationError,
  RazorpayInvalidAmountError,
  RazorpayInvalidReceiptError,
  RazorpayInvalidResponseError,
} from './razorpay-client';

const keyId = 'rzp_test_1234567890';
const keySecret = 'test-only-razorpay-secret';

afterEach(() => {
  vi.useRealTimers();
});

describe('createRazorpayClient', () => {
  it('creates an INR test-mode order using Basic auth, trims receipt, and validates response', async () => {
    const receipt40 = 'r'.repeat(40);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'order_test_001',
            amount: 50000,
            currency: 'INR',
            status: 'created',
          }),
          { status: 200 },
        ),
      );
    const client = createRazorpayClient({ keyId: `  ${keyId}  `, keySecret }, fetchMock);
    const order = await client.createOrder({ amountPaise: 50000, receipt: `  ${receipt40}  ` });

    expect(order).toEqual({
      orderId: 'order_test_001',
      amountPaise: 50000,
      currency: 'INR',
      status: 'created',
      keyId,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    expect(init.headers).toMatchObject({
      authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`,
    });
    expect(JSON.parse(init.body as string)).toEqual({
      amount: 50000,
      currency: 'INR',
      receipt: receipt40,
    });
  });

  it('rejects live keys, missing credentials, <100 paise, and invalid receipts before fetch', async () => {
    const fetchMock = vi.fn();
    for (const badConfig of [
      { keyId: 'rzp_live_1234567890', keySecret },
      { keyId: undefined, keySecret },
      { keyId, keySecret: '   ' },
    ]) {
      await expect(
        createRazorpayClient(badConfig, fetchMock).createOrder({
          amountPaise: 50000,
          receipt: 'r',
        }),
      ).rejects.toBeInstanceOf(RazorpayConfigurationError);
    }

    const client = createRazorpayClient({ keyId, keySecret }, fetchMock);
    await expect(client.createOrder({ amountPaise: 99, receipt: 'r' })).rejects.toBeInstanceOf(
      RazorpayInvalidAmountError,
    );
    for (const badReceipt of ['', '   ', 'r'.repeat(41)]) {
      await expect(
        client.createOrder({ amountPaise: 50000, receipt: badReceipt }),
      ).rejects.toBeInstanceOf(RazorpayInvalidReceiptError);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sanitizes HTTP 401/500 errors and rejects non-JSON or mismatched 200 responses', async () => {
    for (const status of [401, 500]) {
      const httpFetch = vi
        .fn()
        .mockResolvedValueOnce(new Response(`secret leak ${keySecret}`, { status }));
      await expect(
        createRazorpayClient({ keyId, keySecret }, httpFetch).createOrder({
          amountPaise: 50000,
          receipt: 'r',
        }),
      ).rejects.toMatchObject({
        name: 'RazorpayHttpError',
        message: `Razorpay order request failed with status ${status}.`,
      });
    }

    const htmlFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>502</html>', { status: 200 }));
    await expect(
      createRazorpayClient({ keyId, keySecret }, htmlFetch).createOrder({
        amountPaise: 50000,
        receipt: 'r',
      }),
    ).rejects.toBeInstanceOf(RazorpayInvalidResponseError);

    for (const payload of [
      null,
      { id: 'order_1', amount: 49999, currency: 'INR', status: 'created' },
      { id: 'order_1', amount: 50000, currency: 'USD', status: 'created' },
      { amount: 50000, currency: 'INR', status: 'created' },
    ]) {
      const badFetch = vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }));
      await expect(
        createRazorpayClient({ keyId, keySecret }, badFetch).createOrder({
          amountPaise: 50000,
          receipt: 'r',
        }),
      ).rejects.toBeInstanceOf(RazorpayInvalidResponseError);
    }
  });

  it('sanitizes network failures and aborts stalled fetch or body reads at 10 seconds', async () => {
    const netFetch = vi.fn().mockRejectedValueOnce(new Error(`failed with ${keySecret}`));
    await expect(
      createRazorpayClient({ keyId, keySecret }, netFetch).createOrder({
        amountPaise: 50000,
        receipt: 'r',
      }),
    ).rejects.toMatchObject({
      name: 'RazorpayNetworkError',
      message: 'Razorpay order request failed due to a network error.',
    });

    vi.useFakeTimers();
    const stalledFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return Promise.resolve({
        ok: true,
        json: () =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }),
      } as unknown as Response);
    });
    const pending = createRazorpayClient({ keyId, keySecret }, stalledFetch).createOrder({
      amountPaise: 50000,
      receipt: 'r',
    });
    const expectation = expect(pending).rejects.toMatchObject({
      name: 'RazorpayTimeoutError',
      message: 'Razorpay order request timed out.',
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await expectation;
  });
});
