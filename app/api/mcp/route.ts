import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from '@/lib/mcp-server';

export const dynamic = 'force-dynamic';

/**
 * WatchThis MCP server — the whole product as tools for AI agents.
 * Streamable HTTP, stateless (one server + transport per request, no
 * session state), at /api/mcp. Read tools fetch public market data;
 * build_swap returns an UNSIGNED Jupiter transaction for the agent's
 * own wallet to sign — this server never signs, sends, or holds funds.
 */
async function handle(request: Request): Promise<Response> {
  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    // JSON responses instead of SSE streams: a stateless server has no
    // server-initiated notifications to stream, and plain JSON avoids
    // streaming-response buffering issues on serverless hosts (the
    // live MCP handshake timed out with SSE on Vercel).
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(request);
}

export async function GET(): Promise<Response> {
  return Response.json({
    name: 'watchthis',
    version: '1.0.0',
    protocol: 'MCP Streamable HTTP (stateless)',
    endpoint: '/api/mcp',
    description:
      'Solana long-tail token intelligence as MCP tools: daily brief, trending pools, top movers, pool detail, safety scores, mover insight, smart money, narratives, launchpad survival, screener, alerts, swap quotes, and unsigned swap building (your wallet signs).',
    tools: [
      'get_daily_brief',
      'get_trending_pools',
      'get_top_movers',
      'get_pool',
      'get_token_safety',
      'get_mover_insight',
      'get_smart_money',
      'get_narratives',
      'get_survival_study',
      'screen_pools',
      'get_alerts',
      'get_swap_quote',
      'build_swap',
    ],
    connect: 'Point an MCP client at this URL as a Streamable HTTP server (e.g. via mcp-remote for Claude Desktop).',
  });
}
