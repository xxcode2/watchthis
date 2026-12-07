# Live chart embeds

Drop a WatchThis chart into any newsletter, blog, or docs page. The chart
stays live after publishing — no API key, no JavaScript, just an iframe.

## Snippet

On any token page, click **Embed chart**, pick which chart to embed, and
copy the snippet. It looks like this (PQC pool shown):

```html
<iframe src="https://watch-this-five-lac.vercel.app/embed/token/6qUUCwD9fyRafora8XVmdApQBxCkbUiZTMkcYD47rWsS?chart=all" width="100%" height="680" frameborder="0" title="WatchThis live chart: PQC"></iframe>
```

## Options

| `chart` param | Shows | Suggested height |
| --- | --- | --- |
| `all` (default) | Price chart + holders chart | 680 |
| `price` | Price chart only | 440 |
| `holders` | Holders chart only | 440 |

The embed page also shows the live price, 24h change, liquidity, 24h
volume, FDV, and market cap, plus a "View on WatchThis" link.

## How it works

- The embed page is `/embed/token/{poolAddress}` — the same address the
  token page uses, so any pool or mint address works.
- Price comes from CoinGecko OHLCV (24H/7D tabs in the chart); holders
  come from the CoinGecko holders chart (7D/30D/Max tabs). Both refresh
  every 60 seconds.
- The iframe document is same-origin with the `/api/*` routes it fetches,
  so no CORS setup is needed, and the site sets no `X-Frame-Options`
  header, so any site may frame it.
- Dark theme only, matching the site. The embed page is `noindex` — it is
  not a content page.
- If a token cannot be resolved, or an endpoint is unsupported for it,
  the embed degrades gracefully (friendly message / hidden panel) instead
  of breaking the host page.
