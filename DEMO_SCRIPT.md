# WatchThis Demo Video Script — FINAL (v1)

**Status:** Final script, 8 Dec 2026. Replaces the 3 Dec 60–90s draft (obsolete:
it described the old layout — "New Pools" left column, "Top Gainers & Losers"
right column, Watchlist section — and predates the redesign + features 2–6.
X-ray has been REMOVED from the app and does not appear in this script.)

**Target:** 2:37, ≤ 3 min (Superteam Earn Long Tail submission).
**Language:** English. **Pace:** ~140 words/min.
**Narration:** 409 words → ≈ 2:39 at the measured TTS pace (~155 wpm; the
podcast-helper render of the first draft ran 345 words in 134 s). See word
counts per section below.
**Format:** 1920×1080, 30 fps, MP4. Branded motion video (v2): 2.5 s intro
(grid + "WatchThis" wordmark scale/fade-in + "LIVE SOLANA INTELLIGENCE" +
pulsing Live dot + scrolling token ticker, no narration), 7 narration
segments over fresh screenshots with eased Ken Burns (smoothstep zoom/pan) +
animated title cards (fade + slide-in, fade-out), 3 s outro end card
(site URL + "Powered by CoinGecko"), thin #16C784 progress bar along the
bottom throughout, 0.8 s crossfades. TTS voiceover delayed 2.5 s so it
starts after the intro. No camera footage, no fake UI, no music.
**Total runtime (v2): 156.5 s (2:37)** — 2.5 s intro + 151.84 s narration +
3 s outro, minus one 0.8 s xfade overlap.

**Live site:** https://watch-this-five-lac.vercel.app

---

## Narration script

### 0 — Branded intro (0:00–0:02.5, no narration)

> (No voiceover.) Grid background + "WatchThis" wordmark scaling/fading in,
> "LIVE SOLANA INTELLIGENCE", pulsing green Live dot, token ticker scrolling
> at the bottom (symbols only, no prices).

### 1 — Hook + Homepage + Daily Brief (0:02.5–0:32.2, 80 words)

> Solana's long tail moves in minutes. New tokens launch, pump, and rug before
> most dashboards even refresh. WatchThis is a live dashboard for Solana's long
> tail — every new pool, every mover, and the story behind the numbers. No more
> switching between five tabs to figure out what's moving — it's all here,
> updating live. Start on the homepage: the Daily Brief sums up the day in one
> screen — what's hot, what's risky, and what's worth a second look.

**Visual:** `docs/screenshots/homepage.png` — full homepage, slow zoom toward
the Daily Brief section. Title card: "WatchThis — Live Solana Intelligence".

### 2 — Token page: chart + Safety + Live trades (0:32.2–1:06.0, 91 words)

> Open any token and you get the full dossier. A live OHLCV chart with real
> candles. A Safety score that checks mint and freeze authority, holder
> concentration, liquidity, and pool age — so you can spot a rug before you ape
> in. And a live trades feed, showing buys and sells as they happen on-chain.
> The token page also shows who the top traders are, and whether smart money
> is buying, holding, or exiting. Every number on the page comes from live
> CoinGecko data — no stale snapshots, no made-up figures.

**Visual:** `docs/screenshots/token.png` — PQC token page
(`/token/6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS`), top of page:
OHLCV chart, Statistics, "Why did it move?", Safety score. (Live trades and
the holders chart sit below the fold.) Title card: "Every token, the full dossier".

### 3 — Screener: score + sliders + scatter (1:06.0–1:35.3, 79 words)

> The Screener does the hunting for you. Every pool gets a score out of one
> hundred — safety, smart money, momentum, and liquidity — and a verdict: Buy,
> Watch, or Avoid. Each score breaks down into four parts, so you can see
> exactly what drove the verdict — and what to double-check before you act.
> Don't agree with the weights? Move the sliders and it re-scores instantly.
> The scatter plot maps liquidity against volume, so the outliers jump out.

**Visual:** `docs/screenshots/screener.png` — Screener page: weight sliders
and scored candidate cards with decision logs. (The scatter plot sits below
the fold.) Title card: "Screener — Buy, Watch, or Avoid".

### 4 — Telegram alerts (1:35.3–2:02.0, 72 words)

> When the Screener finds a Buy, it doesn't wait for you to check the site. It
> sends a Telegram alert. On December 8th, it flagged QBTC at 85 out of 100 —
> mint revoked, top holders under 6 percent, buyers 96 percent of traders — and
> the alert landed at 10:46 in the morning. Earlier that day it called UBF at
> 81 and QRL at 84. Same system, same rules, no hype.

**Visual:** `docs/screenshots/telegram-preview.png` — the "Telegram alert"
preview section on the Screener page (the site's own preview panel; the phone
mockup shows the real QRL alert text). Title card: "Alerts that find you".
**DO NOT fabricate a Telegram screenshot.** The numbers in this section are
real, from `~/workspace/watchthis-screener/decisions.jsonl` (see Honesty notes).

### 5 — Swap + Portfolio (2:02.0–2:22.1, 54 words)

> Found something you like? Swap right here, powered by Jupiter — live quotes,
> your wallet signs, WatchThis never holds your funds. And your Portfolio
> tracks profit and loss and allocation at a glance — connect your wallet
> read-only, or paste any address to check a portfolio — so you always know
> where you stand.

**Visual:** `docs/screenshots/portfolio.png` (Portfolio connect-wallet state)
then the token page's swap panel (wallet-connect state). Title card: "Swap via Jupiter — you sign, you hold".
**The video shows the swap panel only. No quote is shown, no swap is executed
on camera and the narration never claims a swap completed** — real-wallet
end-to-end swap is NOT yet verified (see Honesty notes).

### 6 — Close (2:22.1–2:34.3, 33 words)

> WatchThis — live Solana intelligence, powered by CoinGecko. Built for the
> Superteam Earn Long Tail hackathon. The long tail moves fast. Watch it live.
> Try it now at watch-this-five-lac dot vercel dot app.

**Visual:** Homepage again, wide shot. End card: "WatchThis — watch-this-five-lac.vercel.app — Powered by CoinGecko".

### 7 — Outro end card (2:33.5–2:36.5, no narration)

> (No voiceover.) Same grid background: "watch-this-five-lac.vercel.app"
> fading in, then "Powered by CoinGecko" below it. The #16C784 progress bar
> reaches full width as the video ends.

---

## Word count / timing

| Section | Words | ≈ seconds @~155 wpm |
|---|---|---|
| 1 Hook + homepage | 80 | 31 |
| 2 Token page | 91 | 35 |
| 3 Screener | 79 | 31 |
| 4 Telegram | 72 | 28 |
| 5 Swap + Portfolio | 54 | 21 |
| 6 Close | 33 | 13 |
| **Total** | **409** | **≈ 159 s (2:39)** |

Actual TTS duration governs the final cut; the assembly script sizes each
slideshow segment to its narration segment. Final video (v2): **156.5 s
(2:37)** — 2.5 s intro + 151.84 s narration + 3 s outro, minus one 0.8 s
xfade overlap. Narration starts at 0:02.5 (delayed past the intro) and ends
at 2:34.3; the outro runs silent to 2:36.5.

---

## Honesty notes (what is verified vs. not)

**Verified (real data used in the video):**
- Daily Brief, OHLCV chart, Safety score, Live trades, Screener scoring +
  weight sliders + scatter plot, Telegram preview panel, Jupiter swap quote
  screen, Portfolio PnL + allocation bar — all exist in the live app at HEAD
  `bb69cbb` (checked in code 8 Dec 2026).
- Telegram alert figures, from `~/workspace/watchthis-screener/decisions.jsonl`:
  - **QBTC — BUY 85/100**, sent (`alerted: true`) 2026-12-08 03:46:11 UTC =
    **10:46 WIB**, message_id 20. Parts: safety 89, smart money 93, momentum
    100, liquidity 39. Mint + freeze revoked; top-10 holders 5.7% (excl. LP);
    1,997 holders; buyers 96% of unique traders (1h + 6h); price +58.5% / 24h;
    liquidity $188,613.
  - **UBF — BUY 81/100**, sent 2026-12-08 02:36:10 UTC = **09:36 WIB**.
    Mint + freeze revoked; top-10 holders 18.9%; 2,035 holders; buyers 99%.
  - **QRL — BUY 84/100**, sent 2026-12-08 03:16:10 UTC = **10:16 WIB**.
    Mint + freeze revoked; top-10 holders 10.6%; 2,035 holders; buyers 99%;
    price +95.8% / 24h.
  - AINEX also scored BUY 81 the same morning, but its alert was skipped by
    the 6h per-token cooldown — it is NOT claimed as sent.
- Swap: Jupiter quote + wallet-sign flow is in the UI; WatchThis never holds
  funds (stated in the UI copy itself).

**NOT verified — the script deliberately does not claim these:**
- Real-wallet swap end-to-end (quote → sign → on-chain confirmation) has NOT
  been executed/verified. The video shows the quote screen only.
- No Telegram screenshot is shown; only the site's own preview section and
  the real alert text. No chat UI is faked.
- All prices/scores shown are a snapshot at recording time, not live in the
  exported video.

## Production notes

- **Voiceover:** generated with the `generate_podcast` skill's `podcast-helper`
  (`/opt/muse/skills/generate_podcast/scripts/podcast-helper generate`),
  single narrator "Muse", voice `avocado_v2:MAI_03` ("Helio", M, American,
  friendly), backend `ctts`, 151 s. Output:
  `~/workspace/watchthis-ui/video/narration.mp3` (copy of the catalog episode
  `~/workspace/podcasts/watchthis-demo-video-narration-2026-12-08/*.mp3`).
  Attempted first: edge-tts 7.4.2 (`pip install --user edge-tts`) — install
  succeeded but synthesis failed twice: (1) direct connect to
  `speech.platform.bing.com` → SSL `WRONG_VERSION_NUMBER` (egress proxy
  intercepts); (2) with the proxy passed explicitly → socket read timeout
  after ~60 s. Not retried further; the podcast-helper path worked on the
  first try.
- **Assembly:** `~/workspace/watchthis-ui/video/assemble.sh` — ffmpeg 8.1.2,
  1920×1080, eased Ken Burns (smoothstep zoom/pan) + animated title cards
  (fade + slide-in, fade-out) + branded intro/outro + #16C784 progress bar +
  0.8 s crossfades. Test render (v2, old stand-in screenshots, DRAFT
  watermark): `/tmp/draft-v2.mp4`, 156.57 s, verified frame-by-frame
  (intro wordmark/ticker, title mid-fade-in/out, mid-segment progress bar,
  outro) + audio checks (intro/outro silent, narration present from 2.5 s).
  Draft with old screenshots: `~/workspace/watchthis-ui/video/draft.mp4` (v1).
- **Final assembly** needs the 5 fresh screenshots listed in "Shot list" below,
  placed in `~/workspace/watchthis/docs/screenshots/`. Re-run `assemble.sh`
  with `SHOTS_DIR=~/workspace/watchthis/docs/screenshots` and drop the
  `DRAFT` watermark (see script header).
- **Music:** none (voiceover only) — keep it clean for judging.
- **Old screenshots** (`~/workspace/watchthis-ui/color-*.png`, 7 Dec, 1440 px
  wide, up to 3400 px tall) are STALE stand-ins only — pre-redesign UI, wrong
  aspect, must NOT ship in the final video. Verified in the draft frames: the
  old homepage shows "No pools available" empty states and the old screener
  shows a "Could not load pools / Set COINGECKO_API_KEY" error banner. Fresh
  captures must be taken with data loaded.

## Shot list (for parent — fresh browser screenshots, 1920×1080)

| # | File (in `~/workspace/watchthis/docs/screenshots/`) | Page |
|---|---|---|
| 1 | `homepage.png` | https://watch-this-five-lac.vercel.app |
| 2 | `token.png` | https://watch-this-five-lac.vercel.app/token/6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS (PQC) |
| 3 | `screener.png` | https://watch-this-five-lac.vercel.app/screener |
| 4 | `portfolio.png` | https://watch-this-five-lac.vercel.app/portfolio |
| 5 | `telegram-preview.png` | https://watch-this-five-lac.vercel.app/screener — scroll to the "Telegram alert" preview section |

Full-page captures are fine (assembly crops/scales to 1920×1080); viewport
1920×1080, wait for data to load before capturing.
