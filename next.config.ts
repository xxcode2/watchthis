import type { NextConfig } from 'next';

// Keep this minimal: cacheComponents was removed because it is
// incompatible with `export const dynamic = 'force-dynamic'` on the
// API routes (build error) and caused prerender attempts against
// CoinGecko at build time. Tailwind v4 needs no Turbopack CSS rule.
const nextConfig: NextConfig = {};

export default nextConfig;
