const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

let parsedApiUrl: URL;

try {
  parsedApiUrl = new URL(configuredApiUrl);
} catch {
  throw new Error('NEXT_PUBLIC_API_URL must be a valid URL.');
}

if (!['http:', 'https:'].includes(parsedApiUrl.protocol)) {
  throw new Error('NEXT_PUBLIC_API_URL must use HTTP or HTTPS.');
}

export const apiBaseUrl = parsedApiUrl.toString().replace(/\/+$/, '');
