import { Connection } from '@solana/web3.js';

/**
 * Solana RPC endpoints, in priority order.
 *
 * api.mainnet-beta.solana.com (the official public RPC) returns 403
 * "Access forbidden" for some browsers/IPs — verified from a real user
 * report (2026-12-04) — so it is NOT the primary anymore.
 * solana-rpc.publicnode.com is a free, keyless public RPC that answered
 * getVersion + getBalance from this VM while mainnet-beta was blocking
 * the user.
 */
export const PUBLIC_RPC_ENDPOINTS = [
  'https://solana-rpc.publicnode.com',
  'https://api.mainnet-beta.solana.com',
] as const;

/**
 * Endpoint list with an env override first. Server reads SOLANA_RPC_URL,
 * the browser reads NEXT_PUBLIC_SOLANA_RPC_URL (inlined at build time).
 * If the override is set, it is tried first and the public list is the
 * fallback.
 */
export function getRpcEndpoints(): string[] {
  const override =
    process.env.SOLANA_RPC_URL ?? process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  if (override) {
    return [override, ...PUBLIC_RPC_ENDPOINTS.filter((e) => e !== override)];
  }
  return [...PUBLIC_RPC_ENDPOINTS];
}

async function probe(endpoint: string, timeoutMs: number): Promise<boolean> {
  try {
    const conn = new Connection(endpoint, 'confirmed');
    await Promise.race([
      conn.getVersion(),
      new Promise<never>((_resolve, reject) =>
        globalThis.setTimeout(() => reject(new Error('RPC probe timeout')), timeoutMs),
      ),
    ]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns a Connection to the first endpoint that answers. If none
 * answers, returns a Connection to the first endpoint anyway so the
 * caller gets a real RPC error instead of a crash.
 */
export async function createWorkingConnection(timeoutMs = 8000): Promise<Connection> {
  const endpoints = getRpcEndpoints();
  for (const endpoint of endpoints) {
    if (await probe(endpoint, timeoutMs)) {
      return new Connection(endpoint, 'confirmed');
    }
  }
  return new Connection(endpoints[0], 'confirmed');
}
