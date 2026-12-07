import { PublicKey } from '@solana/web3.js';
import { getMint } from '@solana/spl-token';
import { getPoolForAddress, getTokenHolderInfo, getTopHolders } from './coingecko';
import type { TopHolderRow } from './coingecko';
import { createWorkingConnection } from './rpc';
import type { SafetyCheck, TokenSafety } from './types';

const RPC_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) =>
      globalThis.setTimeout(() => reject(new Error('RPC timeout')), ms),
    ),
  ]);
}

/** Mint + freeze authority straight from the Solana mint account. */
async function getMintAuthorities(
  mintAddress: string,
): Promise<{ mintAuthority: string | null | undefined; freezeAuthority: string | null | undefined }> {
  try {
    const connection = await createWorkingConnection();
    const mint = await withTimeout(
      getMint(connection, new PublicKey(mintAddress)),
      RPC_TIMEOUT_MS,
    );
    return {
      mintAuthority: mint.mintAuthority?.toBase58() ?? null,
      freezeAuthority: mint.freezeAuthority?.toBase58() ?? null,
    };
  } catch {
    return { mintAuthority: undefined, freezeAuthority: undefined };
  }
}

function poolAgeDays(createdAt: string | undefined, now: number): number | null {
  if (!createdAt) return null;
  const t = new Date(createdAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (now - t) / (24 * 60 * 60 * 1000));
}

/**
 * Top-10 share excluding liquidity pools (trading-screener recipe
 * rule): drop rows whose label contains "LP" (case-insensitive) and
 * the row whose address is the pool itself, take the first 10
 * remaining rows, sum their `percentage`. Returns null when there are
 * no usable rows. Pure function — no fetch.
 */
export function calcTop10ExLp(holders: TopHolderRow[], poolAddress: string | null): number | null {
  const filtered = holders.filter(
    (h) =>
      !(h.label !== null && h.label.toLowerCase().includes('lp')) &&
      (poolAddress === null || h.address !== poolAddress),
  );
  const top10 = filtered.slice(0, 10);
  if (top10.length === 0) return null;
  return top10.reduce((s, h) => s + h.percentage, 0);
}

/**
 * Safety check for one token. The `address` param accepts a pool or a
 * token mint address (same as the token detail page). Every source is
 * fetched best-effort: if the RPC is down or an endpoint needs a plan
 * the key does not have, that check reports 'unknown' instead of
 * failing the whole panel.
 */
export async function getTokenSafety(address: string): Promise<TokenSafety> {
  const pool = await getPoolForAddress(address);
  const mintAddress = pool.base_token.address;
  const now = Date.now();

  const [authorities, holderInfo, holders] = await Promise.all([
    getMintAuthorities(mintAddress),
    getTokenHolderInfo(mintAddress).catch(() => ({ holderCount: null, top10Share: null })),
    getTopHolders(mintAddress).catch(() => []),
  ]);

  const top10Share =
    holderInfo.top10Share ??
    (holders.length > 0 ? holders.slice(0, 10).reduce((s, h) => s + h.percentage, 0) : null);

  // Ex-LP concentration for the screener (informational here — the
  // score below still uses top10Share, exactly as before).
  const top10ShareExLp = calcTop10ExLp(holders, pool.address);

  let score = 100;
  const checks: SafetyCheck[] = [];

  if (authorities.mintAuthority === undefined) {
    checks.push({
      id: 'mint',
      label: 'Mint authority',
      status: 'unknown',
      detail: 'Could not verify — the Solana RPC did not answer.',
    });
  } else if (authorities.mintAuthority === null) {
    checks.push({
      id: 'mint',
      label: 'Mint authority',
      status: 'pass',
      detail: 'Renounced — no new tokens can ever be minted.',
    });
  } else {
    score -= 25;
    checks.push({
      id: 'mint',
      label: 'Mint authority',
      status: 'fail',
      detail: 'Still live — the creator can mint more tokens at any time.',
    });
  }

  if (authorities.freezeAuthority === undefined) {
    checks.push({
      id: 'freeze',
      label: 'Freeze authority',
      status: 'unknown',
      detail: 'Could not verify — the Solana RPC did not answer.',
    });
  } else if (authorities.freezeAuthority === null) {
    checks.push({
      id: 'freeze',
      label: 'Freeze authority',
      status: 'pass',
      detail: 'Renounced — nobody can freeze your tokens.',
    });
  } else {
    score -= 20;
    checks.push({
      id: 'freeze',
      label: 'Freeze authority',
      status: 'fail',
      detail: 'Still live — the creator can freeze token accounts.',
    });
  }

  if (top10Share === null) {
    checks.push({
      id: 'holders',
      label: 'Top 10 holders',
      status: 'unknown',
      detail: 'Holder data unavailable for this token.',
    });
  } else if (top10Share <= 30) {
    checks.push({
      id: 'holders',
      label: 'Top 10 holders',
      status: 'pass',
      detail: `Hold ${top10Share.toFixed(1)}% of supply — well distributed.`,
    });
  } else if (top10Share <= 50) {
    score -= 10;
    checks.push({
      id: 'holders',
      label: 'Top 10 holders',
      status: 'warn',
      detail: `Hold ${top10Share.toFixed(1)}% of supply — a few wallets can move the price.`,
    });
  } else {
    score -= 20;
    checks.push({
      id: 'holders',
      label: 'Top 10 holders',
      status: 'fail',
      detail: `Hold ${top10Share.toFixed(1)}% of supply — heavily concentrated.`,
    });
  }

  const liquidity = pool.liquidity_usd;
  if (!Number.isFinite(liquidity) || liquidity <= 0) {
    checks.push({
      id: 'liquidity',
      label: 'Liquidity',
      status: 'unknown',
      detail: 'Liquidity data unavailable for this pool.',
    });
  } else if (liquidity >= 100_000) {
    checks.push({
      id: 'liquidity',
      label: 'Liquidity',
      status: 'pass',
      detail: `$${Math.round(liquidity).toLocaleString('en-US')} in the pool — healthy depth.`,
    });
  } else if (liquidity >= 10_000) {
    score -= 10;
    checks.push({
      id: 'liquidity',
      label: 'Liquidity',
      status: 'warn',
      detail: `$${Math.round(liquidity).toLocaleString('en-US')} in the pool — thin; large orders will slip.`,
    });
  } else {
    score -= 20;
    checks.push({
      id: 'liquidity',
      label: 'Liquidity',
      status: 'fail',
      detail: `$${Math.round(liquidity).toLocaleString('en-US')} in the pool — very thin, easy to rug.`,
    });
  }

  const ageDays = poolAgeDays(pool.created_at, now);
  if (ageDays === null) {
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'unknown',
      detail: 'Pool creation date unavailable.',
    });
  } else if (ageDays >= 30) {
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'pass',
      detail: `Pool is ${Math.floor(ageDays)} days old — it has survived a month.`,
    });
  } else if (ageDays >= 7) {
    score -= 5;
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'warn',
      detail: `Pool is only ${Math.floor(ageDays)} days old — still young.`,
    });
  } else {
    score -= 10;
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'warn',
      detail: `Pool is only ${Math.floor(ageDays)} days old — brand new, extra care needed.`,
    });
  }

  const verdict = score >= 80 ? 'healthy' : score >= 50 ? 'caution' : 'risk';

  return {
    tokenAddress: mintAddress,
    score: Math.max(0, score),
    verdict,
    checks,
    top10Share,
    top10ShareExLp,
    holderCount: holderInfo.holderCount,
    // The panel shows the first 5 rows; getTopHolders now fetches 20
    // for the screener, so slice here to keep the page unchanged.
    topHolders: holders
      .slice(0, 5)
      .map((h) => ({ rank: h.rank, address: h.address, percentage: h.percentage })),
    mintAuthority: authorities.mintAuthority,
    freezeAuthority: authorities.freezeAuthority,
  };
}
