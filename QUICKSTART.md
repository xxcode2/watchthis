# TailScope QuickStart

Get the app running in 5 minutes.

## Prerequisites
- Node.js 20+
- npm
- A CoinGecko API key (free Demo key from https://www.coingecko.com/en/api/pricing)

## Commands

### 1. Set Your CoinGecko API Key

**On macOS/Linux:**
```bash
export COINGECKO_API_KEY=your_api_key_here
export COINGECKO_API_KEY_TYPE=demo
```

**On Windows (PowerShell):**
```powershell
$env:COINGECKO_API_KEY="your_api_key_here"
$env:COINGECKO_API_KEY_TYPE="demo"
```

**Or create `.env.local` in the project root:**
```
COINGECKO_API_KEY=your_api_key_here
COINGECKO_API_KEY_TYPE=demo
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Run Development Server
```bash
npm run dev
```

### 4. Open in Browser
Visit: **http://localhost:3000**

---

## What to Test

✅ Dashboard loads with live data  
✅ Tables show real CoinGecko prices  
✅ Click a token row → goes to token detail  
✅ Click star icon → adds to watchlist  
✅ Go to /watchlist → see starred tokens  
✅ Use search box to find a token  
✅ Click the chart "24H" / "7D" buttons  
✅ Click Refresh button → updates immediately  
✅ Wait 60 seconds → data refreshes automatically  

---

## Build for Production

```bash
npm run build
npm run start
```

Then visit: **http://localhost:3000**

---

## Deploy to Vercel

```bash
npm install -g vercel
vercel login
vercel env add COINGECKO_API_KEY
# Paste your API key when prompted
vercel env add COINGECKO_API_KEY_TYPE
# Type: demo
vercel --prod
```

Your live URL will be printed.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| "API key not configured" error | Set `COINGECKO_API_KEY` environment variable |
| "Module not found" | Run `npm install` again |
| Blank dashboard | Wait 5 seconds for first API call; check browser console for errors |
| Data looks stale | Click Refresh button, or wait 60 seconds for auto-refresh |

---

## File Structure

```
tailscope/
├── app/                          # Next.js app directory (pages + API routes)
├── src/lib/                      # CoinGecko client + formatting utilities
├── src/components/               # React components (Header, TokenTable, etc.)
├── README.md                     # Full documentation
├── SUBMISSION_GUIDE.md           # How to submit to hackathon
├── BUILD_SUMMARY.md              # What was built
├── DEMO_SCRIPT.md                # Demo video script
├── package.json                  # Dependencies
└── .env.example                  # Environment variables template
```

---

## Key Endpoints (Localhost)

- `http://localhost:3000/` – Dashboard
- `http://localhost:3000/token/EPjFWaLb3odcccccccccccccccccccccccccccc` – Token detail (use a real Solana mint address)
- `http://localhost:3000/watchlist` – Watchlist

## API Routes (Server-Side Proxy)

- `http://localhost:3000/api/trending` – Trending pools
- `http://localhost:3000/api/new-pools` – New pools
- `http://localhost:3000/api/gainers` – Top gainers
- `http://localhost:3000/api/losers` – Top losers
- `http://localhost:3000/api/search?q=BONK` – Search pools

---

That's it! You're ready to build and ship. 🚀

For next steps, see `SUBMISSION_GUIDE.md`.
