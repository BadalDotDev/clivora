// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RazorpaySdkLoadError,
  type RazorpayCheckoutConstructor,
  type RazorpayWindow,
} from '../utils/razorpay-checkout.types';
import {
  RAZORPAY_CHECKOUT_SCRIPT_URL,
  loadRazorpayCheckoutSdk,
  resetRazorpaySdkLoaderForTests,
} from './razorpay-sdk-loader';

function makeFakeConstructor(): RazorpayCheckoutConstructor {
  return vi.fn().mockImplementation(() => ({
    open: vi.fn(),
    close: vi.fn(),
    on: vi.fn(),
  })) as unknown as RazorpayCheckoutConstructor;
}

beforeEach(() => {
  resetRazorpaySdkLoaderForTests();
  delete (window as RazorpayWindow).Razorpay;
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.useRealTimers();
  resetRazorpaySdkLoaderForTests();
  delete (window as RazorpayWindow).Razorpay;
});

describe('loadRazorpayCheckoutSdk', () => {
  it('resolves immediately when window.Razorpay is already available', async () => {
    const FakeRazorpay = makeFakeConstructor();
    (window as RazorpayWindow).Razorpay = FakeRazorpay;

    const ctor = await loadRazorpayCheckoutSdk();
    expect(ctor).toBe(FakeRazorpay);
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });

  it('injects the official SDK script once and deduplicates concurrent loads', async () => {
    const FakeRazorpay = makeFakeConstructor();
    const first = loadRazorpayCheckoutSdk();
    const second = loadRazorpayCheckoutSdk();

    const scripts = document.querySelectorAll('script[src]');
    expect(scripts).toHaveLength(1);
    const script = scripts[0] as HTMLScriptElement;
    expect(script.src).toBe(RAZORPAY_CHECKOUT_SCRIPT_URL);
    expect(script.async).toBe(true);

    (window as RazorpayWindow).Razorpay = FakeRazorpay;
    script.dispatchEvent(new Event('load'));

    await expect(first).resolves.toBe(FakeRazorpay);
    await expect(second).resolves.toBe(FakeRazorpay);
  });

  it('rejects with sanitized error on script error, removes script, and allows retry', async () => {
    const firstAttempt = loadRazorpayCheckoutSdk();
    const failedScript = document.querySelector('script[src]') as HTMLScriptElement;
    failedScript.dispatchEvent(new Event('error'));

    await expect(firstAttempt).rejects.toBeInstanceOf(RazorpaySdkLoadError);
    expect(document.querySelectorAll('script')).toHaveLength(0);

    const FakeRazorpay = makeFakeConstructor();
    const retryAttempt = loadRazorpayCheckoutSdk();
    const retryScript = document.querySelector('script[src]') as HTMLScriptElement;
    (window as RazorpayWindow).Razorpay = FakeRazorpay;
    retryScript.dispatchEvent(new Event('load'));

    await expect(retryAttempt).resolves.toBe(FakeRazorpay);
  });

  it('rejects if script fires load without defining window.Razorpay', async () => {
    const attempt = loadRazorpayCheckoutSdk();
    const script = document.querySelector('script[src]') as HTMLScriptElement;
    script.dispatchEvent(new Event('load'));

    await expect(attempt).rejects.toBeInstanceOf(RazorpaySdkLoadError);
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });

  it('rejects on timeout and cleans up the dynamically injected script', async () => {
    vi.useFakeTimers();
    const attempt = loadRazorpayCheckoutSdk({ timeoutMs: 250 });
    expect(document.querySelectorAll('script')).toHaveLength(1);

    vi.advanceTimersByTime(250);
    await expect(attempt).rejects.toBeInstanceOf(RazorpaySdkLoadError);
    expect(document.querySelectorAll('script')).toHaveLength(0);
  });

  it('reuses an existing script tag instead of appending a duplicate', async () => {
    const existing = document.createElement('script');
    existing.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    document.head.appendChild(existing);

    const FakeRazorpay = makeFakeConstructor();
    const attempt = loadRazorpayCheckoutSdk();
    expect(document.querySelectorAll('script')).toHaveLength(1);

    (window as RazorpayWindow).Razorpay = FakeRazorpay;
    existing.dispatchEvent(new Event('load'));
    await expect(attempt).resolves.toBe(FakeRazorpay);
  });

  it('removes a failed existing script element so a subsequent retry can succeed', async () => {
    const existing = document.createElement('script');
    existing.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    document.head.appendChild(existing);

    const firstAttempt = loadRazorpayCheckoutSdk();
    existing.dispatchEvent(new Event('error'));
    await expect(firstAttempt).rejects.toBeInstanceOf(RazorpaySdkLoadError);
    expect(document.querySelectorAll('script')).toHaveLength(0);

    const FakeRazorpay = makeFakeConstructor();
    const retryAttempt = loadRazorpayCheckoutSdk();
    const retryScript = document.querySelector('script[src]') as HTMLScriptElement;
    expect(retryScript).not.toBe(existing);
    (window as RazorpayWindow).Razorpay = FakeRazorpay;
    retryScript.dispatchEvent(new Event('load'));
    await expect(retryAttempt).resolves.toBe(FakeRazorpay);
  });
});
