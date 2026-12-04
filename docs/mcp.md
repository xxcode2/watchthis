# WatchThis MCP Server — for AI agents

WatchThis exposes its whole product as MCP tools for AI agents, over
Streamable HTTP (stateless) at:

```
https://watch-this-five-lac.vercel.app/api/mcp
```

`GET /api/mcp` returns a human-readable info JSON with the tool list.
No API key is needed; the CoinGecko key stays server-side.

## Tools

| Tool | What it does |
| --- | --- |
| `get_daily_brief` | Grounded daily recap: top gainer, deepest loser, 24h volume + leader, new pools, gainers/losers split, mood verdict, share-ready text. |
| `get_trending_pools` | Trending Solana pools (`limit`, default 20, max 50). |
| `get_top_movers` | Biggest 24h gainers and losers (`limit` per side, default 10). |
| `get_pool` | Full detail for one pool or token (pool address or mint). |
| `get_token_safety` | Rug-risk score 0–100: mint/freeze authority, top-10 holders, liquidity, pool age. |
| `get_mover_insight` | Why did this token move? Volume vs 6-day average, buy/sell split, 7-day range, rule-based verdict. |
| `get_smart_money` | Top 5 traders by realized PnL + combined PnL + who still holds. |
| `get_narratives` | Which Solana sectors are rotating (market-cap-weighted 24h moves). |
| `get_survival_study` | Launchpad survival: share of 7-day and 30-day-old pools still holding ≥ $1,000 liquidity, by launchpad. |
| `screen_pools` | Find pools by criteria: min liquidity/volume/FDV, max age, sort, DEX, safety checks. |
| `get_alerts` | Pumps, dumps, volume milestones, hot new launches — each with a stable id for deduping. |
| `get_swap_quote` | Expected output for a Jupiter swap (buy SOL in / sell % of balance out). Read-only. |
| `build_swap` | One UNSIGNED Jupiter swap transaction for the agent's wallet to sign. |

## Safety: trading tools

- `get_swap_quote` only prices a trade. It never moves funds.
- `build_swap` returns `{ transaction (base64 versioned tx), message }`.
  The agent must sign the transaction with its own wallet and
  broadcast it itself. This server never signs, never sends, never
  holds funds, and cannot alter a signed transaction.
- There is deliberately no auto-trading tool: an agent that trades
  needs its own rules and its own wallet.

## Connecting a client

Any MCP client that speaks Streamable HTTP can use the endpoint
directly. For Claude Desktop (which needs a stdio bridge), use
`mcp-remote`:

```json
{
  "mcpServers": {
    "watchthis": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://watch-this-five-lac.vercel.app/api/mcp"]
    }
  }
}
```

## Verifying it works

```bash
# Info endpoint
curl https://watch-this-five-lac.vercel.app/api/mcp

# Full protocol check with the SDK client (see /tmp/test-watchthis-mcp.cjs)
node /tmp/test-watchthis-mcp.cjs https://watch-this-five-lac.vercel.app
```
