# WatchThis - Live Solana Intelligence

**One-liner:** Live intelligence for Solana's long tail — new pools, top movers, and smart-money flows, powered by CoinGecko.

A real-time dashboard for Solana long-tail tokens powered by CoinGecko data. See trending pools, new launches, top gainers & losers, and build a custom watchlist — all with live prices refreshing every 60 seconds.

## Features

- **Daily Brief** – Auto-generated daily market recap: headline mover, 24h volume, gainers/losers split, new pools in the last 24h, and a market-mood verdict — every sentence grounded in live CoinGecko numbers, with a one-click "Copy summary for X" share text
- **Trending Pools** – Top 20 trending Solana pools with price, 24h change, volume, liquidity, and FDV
- **New Pools** – Latest Solana pool launches with pool age and real-time prices
- **Top Gainers & Losers** – Top pools by 24h price change (green/red), derived from real CoinGecko endpoints (see below)
- **Search** – Live token search by name, symbol, or Solana mint address
- **Price Charts** – Interactive line/area price charts (24h / 7d range) powered by CoinGecko OHLCV data
- **Holders Chart** – Token holder count over 7 / 30 days / max
- **Token Safety Check** – Mint/freeze authority, honeypot flag, developer share, and top-holder concentration, scored with a published methodology
- **Smart Money** – Top traders per token, with a plain-language verdict
- **Why Did It Move?** – Mover insight panel explaining a token's recent move from live data
- **Live Trades** – Recent pool trades, polled every 12 seconds while the token page is on screen
- **Narrative Rotation** – Sector moves over 24h, with real headlines attached from CoinGecko News/Insights (never invented)
- **Launchpad Survival** – Survival study of new launches by launchpad cohort
- **Screener** – Multi-check pool screener (Stage 1 scoring + Stage 2 decision log, scatter view, and scam-token filter); BUY decisions are delivered as live Telegram alerts (10-minute cron)
- **Price Alerts** – Detection for pumps, dumps, volume spikes, and hot new launches
- **Wallet Connect + Portfolio** – Connect Phantom/Solflare, see SOL + SPL balances and lifetime realized/unrealized PnL (balances read server-side)
- **Swap (Jupiter)** – On-site swap on the token page and a standalone `/swap` page; the wallet signs, the server broadcasts
- **Solana Blink / Action** – Trade any token from a shared link (`/api/actions/trade/[mint]`)
- **MCP Server** – The whole product as 13 tools for AI agents at `/api/mcp` (see `docs/mcp.md`)
- **Watchlist** – Star any token to track it; watchlist persists in localStorage and refreshes live
- **Responsive Design** – Layout adapts to mobile, tablet, and desktop
- **Real-time Updates** – All data refreshes every 60 seconds with visible timestamps
- **CoinGecko Attribution** – Every page and data table displays CoinGecko attribution

## Screenshots

![WatchThis homepage with the Daily Brief](docs/screenshots/homepage.png)
*Homepage — Daily Brief, trending pools, and top movers.*

![Token page with chart, Safety Check, and live trades](docs/screenshots/token.png)
*Token page — OHLCV chart, Statistics, "Why did it move?", and Safety Check.*

![Screener with decision log and scatter view](docs/screenshots/screener.png)
*Screener — scored pools and the Stage 2 decision log.*

![Portfolio with PnL and allocation bar](docs/screenshots/portfolio.png)
*Portfolio — connect a Solana wallet to see balances, lifetime PnL, and the allocation bar.*

## What was built since December 1

WatchThis started as TailScope and was rebranded to WatchThis on 3 December 2026. The hackathon work below was built 1–8 December 2026 on top of that earlier base — it is not a from-scratch codebase, and the pre-existing TailScope code (dashboard shell, CoinGecko proxy, token table) was kept and fixed rather than rewritten.

Verified from the commit history (`git log --since=2026-12-01`):

- **CoinGecko data layer fixed** – response normalization, OHLCV chart, and watchlist repaired; gainers/losers re-derived from real endpoints after the invented `/top_gainers` and `/top_losers` paths 404'd; Pro-key domain handling corrected (Demo keys only work on `api.coingecko.com`, Pro keys only on `pro-api.coingecko.com`)
- **Tailwind loader restored** – the Vercel page shipped unstyled until the stripped Tailwind CSS loader was put back
- **Wallet balances moved server-side** – browser calls to public Solana RPCs returned 403, so SOL + SPL balances are now read through a server route with a working-RPC probe and fallback
- **Daily Brief** – grounded daily recap with a copy-for-X summary
- **Narrative Rotation** – sector moves computed honestly from each sector's top coins via `/coins/markets` (the `/coins/categories` 24h-change field proved unusable), with headlines from `/news` + `/insights`
- **Token Safety Check** – mint/freeze authority, honeypot flag, developer share, holder concentration, with the scoring methodology published on the token page
- **Wallet Connect + Portfolio** – Phantom/Solflare connect, server-side balances, lifetime realized/unrealized PnL
- **Smart Money top traders + "Why did it move?" mover insight**
- **Launchpad Survival study** (megafilter, Analyst plan and above)
- **Price-alert detection** (`/api/alerts`) for pumps, dumps, volume spikes, and hot new launches
- **Screener Stage 1 + Stage 2** – full scoring, scam-token filter, decision log, scatter view, and BUY-only Telegram alerts delivered live via a 10-minute cron (BUY only, 6-hour cooldown per token, 20/day cap, gate-aware full-check verification before sending)
- **Live trades feed** – pool trades polled every 12 seconds while the token page is visible
- **Solana Blink / Action** – trade any token from a shared link
- **On-site swap via Jupiter** – migrated from the retired Jupiter v6 host to Swap API v1, added to the token page, then a standalone `/swap` page with UI polish
- **Per-token Open Graph + Twitter cards**
- **Holders chart** on the token page
- **MCP server** – 13 tools at `/api/mcp` (daily brief, trending pools, top movers, pool detail, safety, mover insight, smart money, narratives, survival study, screener, alerts, swap quote, unsigned swap build); live handshake fixed to return JSON instead of SSE
- **UI redesigns, animations, and 3D background** – dense, calm, data-first dark theme; crypto-style animations; four failed animations fixed after QA

Not built in this window: the X-ray "Show the API" drawer was built on 8 December and removed the same day, so it is not part of the submission.

## Live Demo

[Deploy on Vercel](#deployment) or run locally to see it in action.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript (strict mode)
- **Styling:** Tailwind CSS (dark theme only)
- **Charts:** SVG line/area price chart from CoinGecko OHLCV data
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

### How CoinGecko API is used

WatchThis is a CoinGecko-powered dashboard: every number on screen comes from CoinGecko's Onchain and REST APIs, proxied through server-side Next.js Route Handlers (`/api/*`) — the browser never contacts CoinGecko directly. The app uses CoinGecko for market data (trending/new pools, prices, OHLCV candles), for token intelligence (Token Info, top holders, top traders, holders chart), for screening and research (megafilter, wallet PnL, sector data, news), and for the Daily Brief aggregation. Swap pricing and execution do **not** use CoinGecko — that is Jupiter (see "How Solana is used").

### Endpoints Used

| Endpoint | Purpose | Used For |
|----------|---------|----------|
| `/onchain/networks/solana/trending_pools` | Trending Solana pools | Dashboard leaderboard + Daily Brief top gainer |
| `/onchain/networks/solana/new_pools` | Newest Solana pools | New pools section + Daily Brief new-pool count |
| `/onchain/networks/solana/pools` | Top pools by network (2 pages) | Losers list (biggest 24h drops) + Daily Brief volume |
| `/onchain/search/pools` | Live pool search | Header search box |
| `/onchain/networks/solana/tokens/{token_address}` | Single token data | Token detail page |
| `/onchain/networks/solana/tokens/{token_address}/pools` | Pools for a token | Token detail page |
| `/onchain/networks/solana/tokens/{token_address}/info` | Token Info (GT score, authorities, honeypot, developer %, holders) | Screener checks |
| `/onchain/networks/solana/tokens/{token_address}/top_holders` | Largest holders | Token detail page |
| `/onchain/networks/solana/tokens/{token_address}/top_traders` | Top traders by volume | Smart Money panel |
| `/onchain/networks/solana/tokens/{token_address}/holders_chart` | Holder count over 7 / 30 days / max | Holders chart |
| `/onchain/networks/solana/tokens/multi/{addresses}` | Batch token data | Batch lookups |
| `/onchain/networks/solana/pools/{pool_address}` | Single pool data | Token detail page |
| `/onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` | OHLCV candles | Price chart |
| `/onchain/networks/solana/pools/{pool_address}/trades` | Recent pool trades | Live trades feed |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Batch token prices | Watchlist refresh |
| `/onchain/pools/megafilter` | Filtered pools (Analyst plan and above) | Screener + Launchpad Survival study |
| `/onchain/wallets/{address}/pnl` | Wallet lifetime PnL (Analyst plan and above) | Portfolio PnL |
| `/coins/markets` | Top coins per market category | Narrative Rotation (sector move computed from each sector's top 10 coins) |
| `/coins/categories` | Market categories | Sector IDs for Narrative Rotation, verified against this endpoint |
| `/news` | Crypto news headlines (Analyst plan and above) | Narrative headlines |
| `/insights` | CoinGecko Insights (Analyst plan and above) | Narrative headlines (no URL/source in the response) |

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

## How Solana is used

WatchThis reads Solana on-chain data and lets users trade, but it never holds funds — every transaction is signed in the user's own wallet.

- **Wallet Connect** – Phantom and Solflare via `@solana/wallet-adapter-react` (other Wallet Standard wallets also work). Connecting is read-only; nothing is signed until the user starts a swap or a Blink trade.
- **Wallet balances, server-side** – SOL and SPL token balances are read through a server route (`/api/wallet/[address]/balances`) using a server-side RPC connection (PublicNode with fallback). Balances were moved server-side because browser calls to public RPCs returned 403.
- **Swap via Jupiter** – On-site swap on the token page and on the standalone `/swap` page, using the Jupiter Swap API v1 (`lite-api.jup.ag/swap/v1`, or `api.jup.ag/swap/v1` with a key). The flow is: (1) quote — the server asks Jupiter for the expected output; (2) build — the server asks Jupiter for the unsigned versioned transaction; (3) sign — the user's wallet signs it in the browser; (4) send — the server broadcasts the signed transaction over the server-side RPC connection and polls `getSignatureStatus` for up to 30 seconds. The server never holds funds and cannot alter a signed transaction (any change would invalidate the signature).
- **Solana Blink / Action** – `GET`/`POST /api/actions/trade/[mint]` serves a trade Action for any token: live pool stats plus a best-effort safety score on the card, a Jupiter quote + unsigned transaction, 2% slippage. The Blink client renders it and the user's wallet signs.
- **Mint / freeze authority, server-side** – The Safety Check reads a token mint's authorities from the chain via the server-side RPC connection; a revoked mint authority and a revoked freeze authority both score higher.
- **MCP `build_swap`** – The MCP server's trade tool returns an unsigned base64 transaction; the calling agent's wallet signs it. `get_swap_quote` only prices a trade and never moves funds.
- **Not yet verified end-to-end:** a real-wallet swap (quote → sign → broadcast → on-chain confirmation with a real wallet) has been implemented but **not yet verified end-to-end**. Do not treat swap as production-tested.

## Project Structure

```
watchthis/
├── README.md                        # This file
├── DEMO_SCRIPT.md                   # Demo video script
├── docs/
│   ├── mcp.md                       # MCP server docs
│   └── screenshots/                 # Submission screenshots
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
│   │   ├── trending/ new-pools/ gainers/ losers/  # Leaderboard data
│   │   ├── brief/                   # Daily Brief aggregation
│   │   ├── search/ token/ chart/ categories/ prices/
│   │   ├── narratives/ news/        # Narrative Rotation + headlines
│   │   ├── screener/                # Screener scoring, checks, decisions
│   │   ├── survival/                # Launchpad Survival study
│   │   ├── alerts/                  # Price-alert detection
│   │   ├── wallet/[address]/        # Balances (server-side) + PnL
│   │   ├── swap/quote|build|send    # Jupiter swap flow
│   │   ├── actions/trade/[mint]/    # Solana Blink / Action
│   │   └── mcp/                     # MCP server (13 tools)
│   ├── token/
│   │   └── [address]/page.tsx       # Token detail (/token/[address])
│   ├── swap/page.tsx                # Standalone swap page (/swap)
│   └── watchlist/
│       └── page.tsx                 # Watchlist (/watchlist)
└── src/
    ├── lib/
    │   ├── coingecko.ts             # CoinGecko client + caching
    │   ├── rpc.ts                   # Solana RPC connection + fallback
    │   ├── jupiter.ts swap.ts       # Jupiter Swap API v1 + swap engine
    │   ├── wallet.ts                # Server-side wallet balances
    │   ├── safety.ts                # Mint/freeze authority + safety score
    │   ├── screener.ts screen-score.ts token-quality.ts
    │   ├── smartmoney.ts mover.ts trades.ts news.ts
    │   ├── brief.ts                 # Daily Brief builder (pure function)
    │   ├── trade-action.ts          # Blink trade logic
    │   ├── mcp-server.ts            # MCP tool definitions
    │   ├── watchlist.ts             # Watchlist storage + migration
    │   ├── api-helpers.ts           # Shared API error handling
    │   └── format.ts                # Number/price/time formatting
    └── components/
        ├── Header.tsx Hero.tsx DailyBrief.tsx
        ├── TokenTable.tsx PriceChart.tsx HoldersChart.tsx
        ├── SafetyPanel.tsx SmartMoneyPanel.tsx MoverPanel.tsx
        ├── LiveTrades.tsx Narratives.tsx SurvivalCard.tsx
        ├── ScreenerChecks.tsx ScreenerScatter.tsx ScreenerVerdict.tsx
        ├── ScreenerTelegramPreview.tsx
        ├── SwapPanel.tsx ConnectWalletButton.tsx WalletProvider.tsx
        ├── AllocationBar.tsx HoldingPnl.tsx
        ├── SearchBox.tsx LastUpdated.tsx Skeleton.tsx
        └── Background3D.tsx TickerTape.tsx TopMovers.tsx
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
- Layout responsive for mobile, tablet, and desktop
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

This project is provided as-is for hackathon purposes. It started as TailScope and was rebranded to WatchThis during the hackathon — see "What was built since December 1" above for an honest account of what is new and what predates the hackathon.

## Support

If you have questions about WatchThis or CoinGecko API integration:
- Read the [CoinGecko API Docs](https://docs.coingecko.com/reference/introduction)
- Check CoinGecko [API Status](https://status.coingecko.com)
- Review the app's error messages for configuration issues
