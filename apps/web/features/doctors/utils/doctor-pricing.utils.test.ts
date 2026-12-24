import { describe, expect, it } from 'vitest';
import {
  MAX_PRICE_PAISE,
  formatPaiseAsInr,
  formatPaiseToInrInput,
  parseInrToPaise,
} from './doctor-pricing.utils';

describe('parseInrToPaise', () => {
  it('parses valid integer and decimal INR strings without floating-point drift', () => {
    expect(parseInrToPaise('0')).toEqual({ success: true, pricePaise: 0 });
    expect(parseInrToPaise('0.00')).toEqual({ success: true, pricePaise: 0 });
    expect(parseInrToPaise('0.05')).toEqual({ success: true, pricePaise: 5 });
    expect(parseInrToPaise('0.5')).toEqual({ success: true, pricePaise: 50 });
    expect(parseInrToPaise('19.99')).toEqual({ success: true, pricePaise: 1999 });
    expect(parseInrToPaise('500')).toEqual({ success: true, pricePaise: 50000 });
    expect(parseInrToPaise('  125.4  ')).toEqual({ success: true, pricePaise: 12540 });
    expect(parseInrToPaise('00050.25')).toEqual({ success: true, pricePaise: 5025 });
    expect(parseInrToPaise('1000000')).toEqual({ success: true, pricePaise: MAX_PRICE_PAISE });
    expect(parseInrToPaise('1000000.00')).toEqual({ success: true, pricePaise: MAX_PRICE_PAISE });
  });

  it('rejects empty, malformed, negative, and out-of-range inputs', () => {
    expect(parseInrToPaise('')).toEqual({ success: false, error: 'Price is required.' });
    expect(parseInrToPaise('   ')).toEqual({ success: false, error: 'Price is required.' });

    const malformed = [
      '-10',
      '+10',
      '12.345',
      '12.',
      '.50',
      '1e3',
      '₹500',
      '1,000',
      'abc',
      '10.0.0',
    ];
    for (const value of malformed) {
      expect(parseInrToPaise(value)).toEqual({
        success: false,
        error: 'Enter a valid non-negative amount with up to 2 decimal places.',
      });
    }

    const oversized = ['1000000.01', '1000001', '99999999999999999999'];
    for (const value of oversized) {
      expect(parseInrToPaise(value)).toEqual({
        success: false,
        error: 'Price must not exceed ₹10,00,000.00.',
      });
    }
  });
});

describe('formatPaiseToInrInput', () => {
  it('formats integer paise into plain editable INR strings', () => {
    expect(formatPaiseToInrInput(0)).toBe('0');
    expect(formatPaiseToInrInput(5)).toBe('0.05');
    expect(formatPaiseToInrInput(50)).toBe('0.50');
    expect(formatPaiseToInrInput(1999)).toBe('19.99');
    expect(formatPaiseToInrInput(50000)).toBe('500');
    expect(formatPaiseToInrInput(100_000_000)).toBe('1000000');
  });

  it('returns an empty string for invalid negative or non-integer values', () => {
    expect(formatPaiseToInrInput(-1)).toBe('');
    expect(formatPaiseToInrInput(12.5)).toBe('');
  });
});

describe('formatPaiseAsInr', () => {
  it('formats integer paise using Indian digit grouping', () => {
    expect(formatPaiseAsInr(0)).toBe('₹0');
    expect(formatPaiseAsInr(5)).toBe('₹0.05');
    expect(formatPaiseAsInr(1999)).toBe('₹19.99');
    expect(formatPaiseAsInr(50000)).toBe('₹500');
    expect(formatPaiseAsInr(12345600)).toBe('₹1,23,456');
    expect(formatPaiseAsInr(100_000_000)).toBe('₹10,00,000');
  });

  it('returns an em dash for invalid negative or non-integer values', () => {
    expect(formatPaiseAsInr(-1)).toBe('—');
    expect(formatPaiseAsInr(10.5)).toBe('—');
  });
});
