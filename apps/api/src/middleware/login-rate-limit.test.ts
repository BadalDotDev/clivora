import { describe, expect, it } from 'vitest';
import { getAuthenticatedUserRateLimitKey, getClientRateLimitKey } from './login-rate-limit';

describe('getClientRateLimitKey', () => {
  it('accepts a valid IPv4 address', () => {
    expect(getClientRateLimitKey('49.34.238.37')).toBe('49.34.238.37');
  });

  it('normalizes IPv6 addresses to a subnet key', () => {
    const key = getClientRateLimitKey('2001:db8:abcd:12::1');

    expect(key).toBe('2001:db8:abcd::/56');
  });

  it('trims whitespace around an IP address', () => {
    expect(getClientRateLimitKey(' 49.34.238.37 ')).toBe('49.34.238.37');
  });

  it('uses a fallback key when the header is missing', () => {
    expect(getClientRateLimitKey(undefined)).toBe('unknown-client');
  });

  it('uses a fallback key when the header is empty', () => {
    expect(getClientRateLimitKey('')).toBe('unknown-client');
  });

  it('uses a fallback key when the header contains an invalid IP', () => {
    expect(getClientRateLimitKey('203.0.113.77, 49.34.238.37')).toBe('unknown-client');
  });
});

describe('getAuthenticatedUserRateLimitKey', () => {
  it('prefixes and trims a valid authenticated user ID', () => {
    expect(getAuthenticatedUserRateLimitKey('  user-123  ')).toBe('user:user-123');
  });

  it('throws when the authenticated user ID is missing or blank', () => {
    expect(() => getAuthenticatedUserRateLimitKey(undefined)).toThrow(
      'Authenticated user ID is required for rate limiting.',
    );
    expect(() => getAuthenticatedUserRateLimitKey('   ')).toThrow(
      'Authenticated user ID is required for rate limiting.',
    );
  });
});
