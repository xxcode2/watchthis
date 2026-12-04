/**
 * WatchThis MCP server: the whole product as tools for AI agents.
 *
 * Exposed over Streamable HTTP (stateless) at /api/mcp — see
 * app/api/mcp/route.ts. Every tool is a thin wrapper over the same
 * lib functions the website and the /api/* routes already use, so an
 * agent sees exactly the same data a human sees on the dashboard.
 *
 * Read tools only fetch public market data. The two trade tools are
 * safe by construction: get_swap_quote only prices a trade, and
 * build_swap returns an UNSIGNED Jupiter transaction — the agent's
 * own wallet must sign it before anything moves. This server never
 * signs, never sends, never holds funds, and never sees a key.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { buildBrief } from './brief';
import {
  getNarratives,
  getNewPools,
  getPoolForAddress,
  getSurvivalStudy,
  getTopGainers,
  getTopLosers,
  getTrendingPools,
} from './coingecko';
import { detectAlerts } from './alerts';
import { getMoverInsight } from './mover';
import { getSmartMoney } from './smartmoney';
import { getTokenSafety } from './safety';
import { parseScreenerParams, screenPools } from './screener';
import { getSwapQuote } from './swap';
import { executeTrade } from './trade-action';

function text(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function toolError(error: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: error instanceof Error ? error.message : 'Tool failed.',
      },
    ],
    isError: true,
  };
}

function limitPools<T>(pools: T[], limit: number | undefined, fallback: number): T[] {
  const n = limit ?? fallback;
  return pools.slice(0, Math.max(1, Math.min(50, n)));
}

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'watchthis',
    version: '1.0.0',
  });

  server.tool(
    'get_daily_brief',
    'Grounded daily recap of the Solana long-tail market: top gainer, deepest loser, 24h volume + leader, new pools in 24h, gainers/losers split, and a mood verdict. Every number is computed from real pools — nothing is invented. Also returns a share-ready text.',
    {},
    async () => {
      try {
        const [trending, newPools, gainers, losers] = await Promise.all([
          getTrendingPools(),
          getNewPools(),
          getTopGainers(),
          getTopLosers(),
        ]);
        return text(buildBrief({ trending, newPools, gainers, losers }));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_trending_pools',
    'Currently trending Solana pools (CoinGecko), with price, 24h change, volume, liquidity, FDV and pool age.',
    { limit: z.number().int().min(1).max(50).optional().describe('How many pools to return (default 20).') },
    async ({ limit }) => {
      try {
        return text(limitPools(await getTrendingPools(), limit, 20));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_top_movers',
    'Biggest 24h gainers and losers among Solana pools right now.',
    { limit: z.number().int().min(1).max(50).optional().describe('How many per side (default 10).') },
    async ({ limit }) => {
      try {
        const [gainers, losers] = await Promise.all([getTopGainers(), getTopLosers()]);
        return text({
          gainers: limitPools(gainers, limit, 10),
          losers: limitPools(losers, limit, 10),
        });
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_pool',
    'Full detail for one Solana pool or token: price, 24h change, 24h volume, liquidity, FDV, pool age, 24h buys/sells. Accepts a pool address or a token mint address.',
    { address: z.string().describe('Pool address or token mint address.') },
    async ({ address }) => {
      try {
        return text(await getPoolForAddress(address));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_token_safety',
    'Rug-risk score 0-100 for a token (mint/freeze authority live from the mint account, top-10 holder share, liquidity, pool age). Verdicts: 80+ healthy, 50-79 caution, below 50 risk. A check that cannot be verified is reported as unknown and deducts nothing.',
    { address: z.string().describe('Token mint address.') },
    async ({ address }) => {
      try {
        return text(await getTokenSafety(address));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_mover_insight',
    'Why did this token move? 24h/7d change, last-24h volume vs the prior 6-day daily average, 24h buy/sell split, position in the 7-day range, liquidity + pool age, and a rule-based verdict (momentum / thin-rally / heavy-selling / cooling / flat).',
    { address: z.string().describe('Pool address or token mint address.') },
    async ({ address }) => {
      try {
        return text(await getMoverInsight(address));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_smart_money',
    'Top 5 traders by realized PnL for a token (CoinGecko top_traders), with combined realized PnL and how many still hold. Empty when the token is unsupported (stablecoins, wrapped natives, created before 1 Sep 2023).',
    { address: z.string().describe('Token mint address.') },
    async ({ address }) => {
      try {
        return text(await getSmartMoney(address));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_narratives',
    'Which Solana sectors (AI, AI Agents, DePIN, DeFi, RWA, Meme, Gaming, Payments) are rotating up or down: each sector move is computed honestly from its top 10 coins as a market-cap-weighted 24h average.',
    {},
    async () => {
      try {
        return text(await getNarratives());
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_survival_study',
    'Launchpad survival study: for pools created 7 days ago and 30 days ago, grouped by launchpad (Pump.fun, Raydium, Moonshot, Orca, Meteora), what share still holds >= $1,000 liquidity, plus median FDV of survivors and the share still traded in 24h. Sample sizes are always included.',
    {},
    async () => {
      try {
        return text(await getSurvivalStudy());
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'screen_pools',
    'Find Solana pools by criteria: min liquidity, min 24h volume, min FDV, max pool age, sort order, launchpad/DEX, and safety checks (no_honeypot, good_gt_score).',
    {
      minLiquidity: z.number().min(0).optional(),
      minVolume24h: z.number().min(0).optional(),
      minFdv: z.number().min(0).optional(),
      maxAgeHours: z.number().min(1).optional(),
      sort: z
        .enum([
          'h24_volume_usd_desc',
          'reserve_in_usd_desc',
          'h24_price_change_percentage_desc',
          'pool_created_at_desc',
        ])
        .optional(),
      dex: z
        .enum(['pump-fun', 'raydium', 'moonshot', 'orca', 'meteora'])
        .optional()
        .describe('Launchpad / DEX filter. Omit for all.'),
      checks: z.array(z.enum(['no_honeypot', 'good_gt_score'])).optional(),
      page: z.number().int().min(1).max(100).optional(),
    },
    async (args) => {
      try {
        const params = new URLSearchParams();
        if (args.minLiquidity !== undefined) params.set('minLiquidity', String(args.minLiquidity));
        if (args.minVolume24h !== undefined) params.set('minVolume24h', String(args.minVolume24h));
        if (args.minFdv !== undefined) params.set('minFdv', String(args.minFdv));
        if (args.maxAgeHours !== undefined) params.set('maxAgeHours', String(args.maxAgeHours));
        if (args.sort) params.set('sort', args.sort);
        if (args.dex) params.set('dex', args.dex);
        if (args.checks) params.set('checks', args.checks.join(','));
        if (args.page !== undefined) params.set('page', String(args.page));
        return text(await screenPools(parseScreenerParams(params)));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_alerts',
    'Notable events firing right now: pumps (>= +100% 24h), dumps (<= -50%), 24h volume >= $1M, and hot new launches (< 24h old with >= $50k volume). Each alert has a stable id (rule + pool) for deduping and a ready-to-send message with a link to the token page.',
    {},
    async () => {
      try {
        const [trending, gainers, newPools] = await Promise.all([
          getTrendingPools(),
          getTopGainers(),
          getNewPools(),
        ]);
        return text(detectAlerts({ trending, gainers, newPools }));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'get_swap_quote',
    'Expected output for a Jupiter swap. Buy: SOL in, token out (amountSol 0.001-50). Sell: a percentage of the wallet balance out (percent 1-100, owner = wallet address). Read-only — it prices the trade, it never moves funds.',
    {
      address: z.string().describe('Pool address or token mint address.'),
      side: z.enum(['buy', 'sell']),
      amountSol: z.number().min(0.001).max(50).optional().describe('SOL to spend (buy only).'),
      percent: z.number().int().min(1).max(100).optional().describe('Percent of balance to sell (sell only).'),
      owner: z.string().optional().describe('Wallet address holding the token (sell only).'),
    },
    async ({ address, side, amountSol, percent, owner }) => {
      try {
        return text(await getSwapQuote({ address, side, amountSol, percent, owner }));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.tool(
    'build_swap',
    'Build ONE unsigned Jupiter swap transaction for a wallet to sign. Buy: amountSol SOL in (0.001-50). Sell: percent of the wallet token balance out (1-100). Returns { transaction (base64 versioned tx), message }. The agent MUST sign this with its own wallet and broadcast it itself — this server never signs, never sends, and cannot alter the transaction after signing.',
    {
      mint: z.string().describe('Pool address or token mint address.'),
      account: z.string().describe('Wallet address that will sign the transaction.'),
      side: z.enum(['buy', 'sell']),
      amountSol: z.number().min(0.001).max(50).optional().describe('SOL to spend (buy only).'),
      percent: z.number().int().min(1).max(100).optional().describe('Percent of balance to sell (sell only).'),
    },
    async ({ mint, account, side, amountSol, percent }) => {
      try {
        return text(await executeTrade({ mint, account, side, amountSol, percent }));
      } catch (error) {
        return toolError(error);
      }
    },
  );

  return server;
}
