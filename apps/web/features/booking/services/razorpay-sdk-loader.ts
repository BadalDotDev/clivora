'use client';

import {
  RazorpaySdkLoadError,
  type RazorpayCheckoutConstructor,
  type RazorpayWindow,
} from '../utils/razorpay-checkout.types';

export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const DEFAULT_SDK_TIMEOUT_MS = 10_000;

let inFlightLoad: Promise<RazorpayCheckoutConstructor> | null = null;

function getRazorpayConstructor(): RazorpayCheckoutConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as RazorpayWindow).Razorpay;
  return typeof ctor === 'function' ? ctor : null;
}

function findExistingScript(): HTMLScriptElement | null {
  const scripts = document.querySelectorAll('script[src]');
  for (const script of scripts) {
    if (script.getAttribute('src') === RAZORPAY_CHECKOUT_SCRIPT_URL) {
      return script as HTMLScriptElement;
    }
  }
  return null;
}

function resolveTimeoutMs(timeoutMs: number | undefined): number {
  return typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : DEFAULT_SDK_TIMEOUT_MS;
}

/**
 * Safely loads the official Razorpay Checkout JavaScript SDK in the browser.
 * Deduplicates concurrent requests, enforces a timeout, rejects with a sanitized
 * `RazorpaySdkLoadError`, and removes failed scripts (created or existing) so retries work.
 */
export function loadRazorpayCheckoutSdk(options?: {
  timeoutMs?: number;
}): Promise<RazorpayCheckoutConstructor> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new RazorpaySdkLoadError());
  }

  const existingCtor = getRazorpayConstructor();
  if (existingCtor) {
    return Promise.resolve(existingCtor);
  }

  if (inFlightLoad) {
    return inFlightLoad;
  }

  const timeoutMs = resolveTimeoutMs(options?.timeoutMs);

  const loadPromise = new Promise<RazorpayCheckoutConstructor>((resolve, reject) => {
    const existingScript = findExistingScript();
    const createdScript = existingScript === null;
    const script = existingScript ?? document.createElement('script');

    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };

    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      reject(new RazorpaySdkLoadError());
    };

    const handleLoad = () => {
      if (settled) return;
      const ctor = getRazorpayConstructor();
      if (!ctor) {
        fail();
        return;
      }
      settled = true;
      cleanup();
      resolve(ctor);
    };

    const handleError = () => {
      fail();
    };

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);
    timerId = setTimeout(fail, timeoutMs);

    if (createdScript) {
      script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
  });

  inFlightLoad = loadPromise;
  loadPromise.then(
    () => {
      inFlightLoad = null;
    },
    () => {
      inFlightLoad = null;
    },
  );

  return loadPromise;
}

/**
 * Clears the cached in-flight SDK promise for isolated unit tests.
 */
export function resetRazorpaySdkLoaderForTests(): void {
  inFlightLoad = null;
}
