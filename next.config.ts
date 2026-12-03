import type { NextConfig } from 'next';

// cacheComponents is intentionally NOT enabled: it is incompatible with
// `export const dynamic = 'force-dynamic'` on the API routes (build error)
// and caused prerender attempts against CoinGecko at build time.
//
// The Turbopack CSS rule IS required: Tailwind v4 is wired through
// `@tailwindcss/turbopack` in this repo. Removing it broke styling
// completely on Vercel (the built CSS contained raw `@apply` and no
// Tailwind utilities, so the page rendered unstyled). Do not remove it.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // The Solana Actions manifest must be CORS-accessible: Blink clients
  // on other origins fetch it to discover which API backs a shared link.
  async headers() {
    return [
      {
        source: '/.well-known/actions.json',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,OPTIONS' },
          {
            key: 'Access-Control-Allow-Headers',
            value: 'Content-Type, Authorization, Content-Encoding, Accept-Encoding',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
