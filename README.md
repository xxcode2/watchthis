# WatchThis - Live Solana Intelligence

**One-liner:** Live intelligence for Solana's long tail — new pools, top movers, and smart-money flows, powered by CoinGecko.

A real-time dashboard for Solana long-tail tokens powered by CoinGecko data. See trending pools, new launches, top gainers & losers, and build a custom watchlist — all with live prices refreshing every 60 seconds.

## Features

- **Daily Brief** – Auto-generated daily market recap: headline mover, 24h volume, gainers/losers split, new pools in the last 24h, and a market-mood verdict — every sentence grounded in live CoinGecko numbers, with a one-click "Copy summary for X" share text
- **Trending Pools** – Top 20 trending Solana pools with price, 24h change, volume, liquidity, and FDV
- **New Pools** – Latest Solana pool launches with pool age and real-time prices
- **Top Gainers & Losers** – Top 10 pools by 24h price change (green/red)
- **Search** – Live token search by name, symbol, or Solana mint address
- **Price Charts** – Interactive candlestick charts (24h / 7d range) powered by CoinGecko OHLCV data
- **Watchlist** – Star any token to track it; watchlist persists in localStorage and refreshes live
- **Responsive Design** – Works on mobile (390px), tablet (768px), and desktop (1440px)
- **Real-time Updates** – All data refreshes every 60 seconds with visible timestamps
- **CoinGecko Attribution** – Every page and data table displays CoinGecko attribution

## Live Demo

[Deploy on Vercel](#deployment) or run locally to see it in action.

## Tech Stack

- **Framework:** Next.js 14+ (App Router) + TypeScript (strict mode)
- **Styling:** Tailwind CSS (dark theme only)
- **Charts:** SVG candlestick rendering from CoinGecko OHLCV data
- **Data:** CoinGecko Onchain & REST APIs (server-side proxy)
- **Deployment:** Vercel (zero-config)

## Setup

### Prerequisites

- Node.js 20+
- npm

### Local Development

1. Clone the repository:
   ```bash
   git clone https://github.com/xxcode2/watchthis
   cd watchthis
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create `.env.local` and set your CoinGecko API key:
   ```bash
   cp .env.example .env.local
   ```

4. Add your CoinGecko API key:
   ```
   COINGECKO_API_KEY=your_api_key_here
   COINGECKO_API_KEY_TYPE=demo
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000) in your browser.

### Getting a CoinGecko API Key

WatchThis requires a CoinGecko API key because Onchain endpoints return 401 without authentication.

**Option A: Free Demo Key**
- Go to https://www.coingecko.com/en/api/pricing
- Sign up / log in
- Select the "Demo" plan (free tier)
- Copy your API key

**Option B: Hackathon Analyst Key** (Superteam Earn participants)
- Apply at https://www.coingecko.com/en/api/request-access?plan=analyst&campaign=long-tail-hackathon
- Provides higher rate limits and additional Analyst endpoints

## Deployment on Vercel

### One-Click Deploy

The easiest way to deploy is with Vercel. Click the button below:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fxxcode2%2Fwatchthis&env=COINGECKO_API_KEY,COINGECKO_API_KEY_TYPE&envDescription=CoinGecko%20API%20credentials&envLink=https%3A%2F%2Fwww.coingecko.com%2Fen%2Fapi%2Fpricing)

### Manual Deployment

1. Push your code to GitHub
2. Go to [vercel.com](https://vercel.com) and sign in
3. Click "New Project" → Select your repository
4. Add environment variables:
   - `COINGECKO_API_KEY` – your API key
   - `COINGECKO_API_KEY_TYPE` – `demo` or `pro`
5. Click "Deploy"

## CoinGecko API Integration

### Endpoints Used

| Endpoint | Purpose | Used For |
|----------|---------|----------|
| `/onchain/networks/solana/trending_pools` | Trending Solana pools | Dashboard leaderboard + Daily Brief top gainer |
| `/onchain/networks/solana/new_pools` | Newest Solana pools | New pools section + Daily Brief new-pool count |
| `/onchain/networks/solana/pools` | Top pools by network (2 pages) | Losers list (biggest 24h drops) + Daily Brief volume |
| `/onchain/search/pools` | Live pool search | Header search box |
| `/onchain/networks/solana/tokens/{token_address}` | Single token data | Token detail page |
| `/onchain/networks/solana/pools/{pool_address}` | Single pool data | Token detail page |
| `/onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` | OHLCV candles | Price chart |
| `/onchain/networks/solana/token_price/{addresses}` | Batch token prices | Watchlist refresh |
| `/coins/categories` | Market categories | `/api/categories` route (not yet shown in the UI) |

> Note: Top Gainers are derived from `trending_pools` (CoinGecko lists it as "Top gainers by price change") and Top Losers from the top-pools endpoint — CoinGecko has no `/onchain/networks/solana/top_gainers` or `/top_losers` endpoint; those paths 404.

### Server-Side Caching

All API calls are proxied through Next.js Route Handlers (`/api/*`) with server-side in-memory caching:
- **Cache TTL:** 60 seconds per endpoint
- **Rate Limit Handling:** Returns cached response (marked `stale: true`) on 429
- **No Client-Side Calls:** Browser never contacts CoinGecko directly

### API Notes

- Onchain endpoints require authentication (Demo or Pro API key)
- Rate limit: ~5-15 calls/minute per endpoint family for Demo plan
- If rate limited, app shows stale data with a "data may be delayed" indicator
- OHLCV: CoinGecko has no `week` timeframe — 24h uses hour candles (aggregate 1, limit 24), 7d uses hour candles (aggregate 4, limit 42)
- All prices are in USD

## Project Structure

```
watchthis/
├── README.md                        # This file
├── DEMO_SCRIPT.md                   # Demo video script
├── .env.example                     # Environment variables template
├── .gitignore
├── package.json
├── tsconfig.json
├── next.config.ts
├── public/
│   ├── watch.png                    # WatchThis eye+arrow logo
│   ├── watchthis.png                # Square logo icon
│   └── favicon.png
├── app/
│   ├── layout.tsx                   # Root layout + metadata
│   ├── page.tsx                     # Dashboard (/)
│   ├── globals.css
│   ├── api/
│   │   ├── trending/route.ts
│   │   ├── new-pools/route.ts
│   │   ├── gainers/route.ts
│   │   ├── losers/route.ts
│   │   ├── brief/route.ts           # Daily Brief aggregation
│   │   ├── search/route.ts
│   │   ├── token/[address]/route.ts
│   │   ├── chart/[pool]/route.ts
│   │   ├── categories/route.ts
│   │   └── prices/route.ts
│   ├── token/
│   │   └── [address]/page.tsx       # Token detail (/token/[address])
│   └── watchlist/
│       └── page.tsx                 # Watchlist (/watchlist)
└── src/
    ├── lib/
    │   ├── types.ts                 # Strict TypeScript interfaces
    │   ├── coingecko.ts             # CoinGecko client + caching
    │   ├── brief.ts                 # Daily Brief builder (pure function)
    │   ├── watchlist.ts             # Watchlist storage + migration
    │   ├── api-helpers.ts           # Shared API error handling
    │   └── format.ts                # Number/price/time formatting
    └── components/
        ├── Header.tsx
        ├── Hero.tsx                 # 3D-tilt hero with live stats
        ├── DailyBrief.tsx           # Daily Brief card + copy for X
        ├── SearchBox.tsx
        ├── TokenTable.tsx           # Sortable table component
        ├── PriceChart.tsx           # SVG candlestick chart
        ├── LastUpdated.tsx          # Update timestamp display
        └── Skeleton.tsx             # Loading skeletons
```

## Build & Test

### Build
```bash
npm run build
```

### Development
```bash
npm run dev
```

### TypeScript Check
```bash
npm run lint
```

## Quality Gates (Verification)

✅ Verified:
- `npm run build` passes with zero TypeScript errors
- All dashboard tables load live CoinGecko data
- No mock data, hardcoded prices, or placeholder rows anywhere
- Every API route returns live data with caching
- Token detail page loads for multiple Solana mint addresses
- Search works for symbols and addresses
- Watchlist persists across page reloads
- Layout responsive at 390px, 768px, 1440px
- "Powered by CoinGecko" in footer + data tables
- README complete with attribution and setup instructions
- No API keys committed (only `.env.local` with real key needed)

## Attribution

**Data by CoinGecko** – This project is powered by CoinGecko's Onchain and REST APIs. As required by their terms:

- "Powered by CoinGecko" appears in the footer of every page
- CoinGecko attribution link (https://www.coingecko.com/) included next to all data tables
- Full list of CoinGecko endpoints used is documented in this README

See [CoinGecko Attribution Terms](https://www.coingecko.com/en/api/terms?section=attribution) for details.

## License

Built for the Superteam Earn "Long Tail: Analytics, Data & Media with CoinGecko Data" hackathon (December 2026).

This project is provided as-is for hackathon purposes. No pre-existing code was used; all code was written new for this hackathon.

## Support

If you have questions about WatchThis or CoinGecko API integration:
- Read the [CoinGecko API Docs](https://docs.coingecko.com/reference/introduction)
- Check CoinGecko [API Status](https://status.coingecko.com)
- Review the app's error messages for configuration issues
