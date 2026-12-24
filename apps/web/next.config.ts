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
    ];
  },
};

export default config;
