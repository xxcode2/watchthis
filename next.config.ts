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
};

export default nextConfig;
