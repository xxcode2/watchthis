# TailScope Submission Guide

This guide walks you through the final steps to submit TailScope to the Superteam Earn hackathon.

## Status: Ready to Ship ✅

The complete, production-ready application has been built and verified. All code, documentation, and deployment config are in place.

## Step-by-Step Submission

### Step 1: GitHub Repository

**What you need:**
- A public GitHub repository with this code
- Repository URL for submission

**How to do it:**
```bash
# Option A: Create a new repo on GitHub and push this code
git init
git add .
git commit -m "Initial commit: TailScope hackathon entry"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/tailscope.git
git push -u origin main
```

**Or:**
1. Go to https://github.com/new
2. Create a new repo called `tailscope`
3. Click "Create repository"
4. Run the commands shown (push existing repo)

### Step 2: Vercel Deployment

**What you need:**
- A live demo URL (e.g., `https://tailscope-xyz.vercel.app`)
- CoinGecko API key (free Demo key or Analyst key)

**How to do it:**

**A. Quick Deploy Button**
1. Go to https://vercel.com
2. Sign up / log in
3. Click "Add New..." → "Project"
4. Import your GitHub repo
5. Add environment variables:
   - Name: `COINGECKO_API_KEY`
   - Value: `<your_api_key>`
   - Name: `COINGECKO_API_KEY_TYPE`
   - Value: `demo` or `pro`
6. Click "Deploy"
7. Wait 1-2 minutes for deployment to complete
8. Copy the deployment URL (blue link at top)

**B. Manual Vercel CLI**
```bash
npm install -g vercel
vercel login
vercel --env COINGECKO_API_KEY=<your_key> --env COINGECKO_API_KEY_TYPE=demo
```

**Getting the CoinGecko API Key:**
- **Demo Key (free):** https://www.coingecko.com/en/api/pricing → Sign up → Copy API key
- **Analyst Key (free for hackathon):** https://www.coingecko.com/en/api/request-access?plan=analyst&campaign=long-tail-hackathon

### Step 3: Demo Video (60-90 seconds)

**What you need:**
- Recorded video showing the app in action
- Uploaded to YouTube or Loom with shareable link

**How to do it:**

1. **Read the script:**
   - Open `DEMO_SCRIPT.md` in this repo
   - Understand the shots: dashboard tour, search, token detail, chart, watchlist

2. **Record the video:**
   - Open your deployed Vercel app (or localhost:3000)
   - Use OBS, ScreenFlow, Loom, or Camtasia to record
   - Narrate the script as you show each section
   - Total length: 60-90 seconds

3. **Upload:**
   - **YouTube:** Go to youtube.com → Upload → Select video → Publish as Unlisted
   - **Loom:** Go to loom.com → Record → Upload this video instead → Share link
   - Copy the shareable link

### Step 4: Hackathon Submission Form

**Go to:** https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/

**Fill in the form with:**

| Field | Value |
|-------|-------|
| **Title** | TailScope |
| **One-liner** | Live intelligence for Solana's long tail — new pools, top movers, and smart-money flows, powered by CoinGecko. |
| **Live Demo URL** | Your Vercel deployment link (e.g., `https://tailscope-xyz.vercel.app`) |
| **GitHub Repo URL** | Your public GitHub repo URL (e.g., `https://github.com/YOUR_USERNAME/tailscope`) |
| **Video Demo URL** | YouTube or Loom video link |
| **Project Description** | Copy from README intro, or use: "TailScope is a real-time dashboard for Solana long-tail tokens powered by CoinGecko. It shows trending pools, new launches, top gainers & losers, and lets you build a custom watchlist. All data refreshes live every 60 seconds with zero mock data." |
| **Category** | Analytics, Data & Media |

**Submit the form!**

---

## Verification Before Submission

Before you hit submit, verify:

✅ **Live Demo Works**
- Visit your Vercel URL
- Dashboard loads with real CoinGecko data
- Tables refresh every 60 seconds
- Search works
- Click a token and see the detail page
- Star a token and see it appear in watchlist
- Try the chart 24H / 7D switcher

✅ **GitHub Repo is Public**
- Visit your GitHub repo URL
- Make sure it's not private
- README is visible
- No `.env.local` committed (only `.env.example`)

✅ **Demo Video is Watchable**
- Share link works
- Video is 60-90 seconds
- Shows live data (not screenshots)
- Narration is clear

✅ **API Key is Configured**
- If you go to your Vercel project settings → Environment Variables
- `COINGECKO_API_KEY` and `COINGECKO_API_KEY_TYPE` are set
- Never show the actual key in public (Vercel hides it, so you're safe)

---

## Troubleshooting

### "API key not configured" error on the app
- **Vercel:** Check you've set `COINGECKO_API_KEY` environment variable (see Deployment Step 2)
- **Localhost:** Set `export COINGECKO_API_KEY=<your_key>` before running `npm run dev`

### "Data seems slow or missing on Vercel"
- Vercel is cold-starting (first request takes ~5 seconds)
- Refresh the page — data will load from cache on subsequent loads
- This is normal for Vercel's free tier with cold starts

### "Some tables are empty"
- Wait 10 seconds for the first API call to complete
- If still empty, check Vercel logs: Vercel Project → Deployments → Recent → View Function Logs
- Confirm `COINGECKO_API_KEY` is set and valid

### Demo video is too long (over 90 seconds)
- Use video editor to trim down (iMovie, Final Cut Pro, OBS trim feature)
- Or re-record with faster pacing

---

## Deadline

- **Submission closes:** 15 December 2026, 23:59 UTC
- **Results announced:** 22 December 2026

**Submit early to avoid last-minute issues!**

---

## Submission Tracks & Prizes

**You are submitting to:** Analytics, Data & Media track

**Prizes:**
- 1st: $5,000 USDC + 1-year CoinGecko Analyst API ($3,600 value)
- 2nd: $2,500 USDC + 1-year Scale plan
- 3rd: $1,000 USDC + 1-year Pro plan
- 4th: $500 USDC + 1-year Lite plan
- 5th: $250 USDC + 1-year Lite plan

**Judging criteria (what matters):**
- **CoinGecko integration depth (35%):** We use 11 CoinGecko endpoints with real data everywhere ✅
- **Innovation & real-world utility (25%):** Solves real trader problem (long-tail movers, new pools) ✅
- **UX & execution (20%):** Fast, dense dashboard, responsive, one-click to detail ✅
- **Demo & documentation (20%):** Clean README, demo script, live video ✅

**Tie-breaker:** First come, first served → submit early!

---

## Questions?

- **CoinGecko API:** https://docs.coingecko.com/reference/introduction
- **Next.js Docs:** https://nextjs.org/docs
- **Vercel Help:** https://vercel.com/help
- **Hackathon:** https://superteam.fun/earn/hackathon/long-tail

---

**Good luck with your submission! 🚀**
