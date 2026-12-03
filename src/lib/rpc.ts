import { Connection, PublicKey } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';

/**
 * Solana RPC endpoints, in priority order.
 *
 * api.mainnet-beta.solana.com (the official public RPC) returns 403
 * "Access forbidden" for some browsers/IPs — verified from a real user
 * report (2026-12-04) — so it is NOT the primary anymore.
 * solana-rpc.publicnode.com is a free, keyless public RPC that answered
 * getVersion + getBalance from this VM while mainnet-beta was blocking
 * the user.
 *
 * NOTE: endpoints differ per METHOD, not just per client. PublicNode
 * answers getVersion/getBalance but blocks getTokenAccountsByOwner
 * (-32602 "Request blocked", verified 2026-12-04), while mainnet-beta
 * serves it. The probe below therefore checks the token-accounts
 * method too, so the chosen endpoint can actually serve the portfolio.
 */
const PROBE_ADDRESS = new PublicKey('So11111111111111111111111111111111111111112');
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

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) =>
      globalThis.setTimeout(() => reject(new Error('RPC probe timeout')), timeoutMs),
    ),
  ]);
}

async function probe(endpoint: string, timeoutMs: number): Promise<boolean> {
  try {
    const conn = new Connection(endpoint, 'confirmed');
    await withTimeout(conn.getVersion(), timeoutMs);
    // The portfolio needs token accounts, not just a version number:
    // PublicNode passes getVersion but blocks getTokenAccountsByOwner.
    await withTimeout(
      conn.getTokenAccountsByOwner(PROBE_ADDRESS, { programId: TOKEN_PROGRAM_ID }, 'confirmed'),
      timeoutMs,
    );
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
