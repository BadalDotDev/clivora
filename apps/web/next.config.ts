import type { NextConfig } from 'next';

const config: NextConfig = {
  // The shared package ships TypeScript source, so Next has to compile it.
  transpilePackages: ['@clivora/shared'],
  // Linting runs at the repo root (pnpm lint), not inside next build.
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    const noReferrerHeaders = [
      {
        key: 'Referrer-Policy',
        value: 'no-referrer',
      },
    ];

    const connectSources = [
      "'self'",
      'https://*.agora.io',
      'https://*.sd-rtn.com',
      'https://*.edge.agora.io',
      'https://*.edge.sd-rtn.com',
      'wss://*.agora.io',
      'wss://*.sd-rtn.com',
    ];
    if (process.env.NEXT_PUBLIC_API_URL) {
      try {
        connectSources.push(new URL(process.env.NEXT_PUBLIC_API_URL).origin);
      } catch {
        // Invalid URL is handled by runtime env validation.
      }
    }
    if (process.env.NODE_ENV !== 'production') {
      connectSources.push('http://localhost:*', 'http://127.0.0.1:*');
    }

    const videoHeaders = [
      ...noReferrerHeaders,
      {
        key: 'Permissions-Policy',
        value: 'camera=(self), microphone=(self), geolocation=()',
      },
      {
        key: 'Content-Security-Policy',
        value: `connect-src ${connectSources.join(' ')}; media-src 'self' blob: mediastream:;`,
      },
    ];

    return [
      {
        source: '/reset-password',
        headers: noReferrerHeaders,
      },
      {
        source: '/accept-invite',
        headers: noReferrerHeaders,
      },
      {
        source: '/accept-invite/clinic-admin',
        headers: noReferrerHeaders,
      },
      {
        source: '/manage',
        headers: noReferrerHeaders,
      },
      {
        source: '/consult/:clinicSlug',
        headers: videoHeaders,
      },
      {
        source: '/doctor/appointments/:id/video',
        headers: videoHeaders,
      },
    ];
  },
};

export default config;
