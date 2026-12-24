/**
 * Maximum fee supported by the shared `doctorServicePricePaiseSchema` (₹10,00,000.00).
 */
export const MAX_PRICE_PAISE = 100_000_000;

const INR_DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;

const wholeInrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

export type ParseInrResult =
  { success: true; pricePaise: number } | { success: false; error: string };

/**
 * Parses a non-negative INR decimal string into integer paise without floating-point arithmetic.
 */
export function parseInrToPaise(raw: string): ParseInrResult {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return { success: false, error: 'Price is required.' };
  }

  if (!INR_DECIMAL_PATTERN.test(trimmed)) {
    return {
      success: false,
      error: 'Enter a valid non-negative amount with up to 2 decimal places.',
    };
  }

  const [wholePart = '0', fractionalPart = ''] = trimmed.split('.');
  const paddedFraction = fractionalPart.padEnd(2, '0');
  const combinedDigits = `${wholePart}${paddedFraction}`.replace(/^0+/, '') || '0';

  // MAX_PRICE_PAISE is 100_000_000 (9 digits); reject longer values before calling Number().
  if (combinedDigits.length > 9) {
    return { success: false, error: 'Price must not exceed ₹10,00,000.00.' };
  }

  const pricePaise = Number(combinedDigits);
  if (pricePaise > MAX_PRICE_PAISE) {
    return { success: false, error: 'Price must not exceed ₹10,00,000.00.' };
  }

  return { success: true, pricePaise };
}

/**
 * Formats integer paise as an editable plain INR string (e.g. `50000` -> `"500"`, `1999` -> `"19.99"`).
 */
export function formatPaiseToInrInput(pricePaise: number): string {
  if (!Number.isInteger(pricePaise) || pricePaise < 0) {
    return '';
  }

  const rupees = Math.floor(pricePaise / 100);
  const paise = pricePaise % 100;

  if (paise === 0) {
    return String(rupees);
  }

  return `${rupees}.${String(paise).padStart(2, '0')}`;
}

/**
 * Formats integer paise for display using Indian digit grouping without floating-point division.
 */
export function formatPaiseAsInr(pricePaise: number): string {
  if (!Number.isInteger(pricePaise) || pricePaise < 0) {
    return '—';
  }

  const rupees = Math.floor(pricePaise / 100);
  const paise = pricePaise % 100;
  const formattedRupees = wholeInrFormatter.format(rupees);

  if (paise === 0) {
    return `₹${formattedRupees}`;
  }

  return `₹${formattedRupees}.${String(paise).padStart(2, '0')}`;
}
