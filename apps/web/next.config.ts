import type { NextConfig } from 'next';

const config: NextConfig = {
  // The shared package ships TypeScript source, so Next has to compile it.
  transpilePackages: ['@clivora/shared'],
  // Linting runs at the repo root (pnpm lint), not inside next build.
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      {
        source: '/reset-password',
        headers: [
          {
            key: 'Referrer-Policy',
            value: 'no-referrer',
          },
        ],
      },
    ];
  },
};

export default config;
