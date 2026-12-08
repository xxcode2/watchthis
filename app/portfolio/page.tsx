'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import type { WalletBalances } from '@/lib/wallet';
import { AllocationBar } from '@/components/AllocationBar';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { HoldingPnl, formatPnlUsd, pnlToneClass } from '@/components/HoldingPnl';
import { SkeletonTable } from '@/components/Skeleton';
import { formatPriceFull } from '@/components/display-format';
import { formatLargeNumber, formatPercent } from '@/lib/format';
import type { TokenPrice } from '@/lib/types';
import type { TokenMeta, WalletPnl } from '@/lib/coingecko';
import { loadWatchlist } from '@/lib/watchlist';

const ConnectWalletButton = dynamic(
  () => import('@/components/ConnectWalletButton').then((m) => m.ConnectWalletButton),
  { ssr: false },
);

/** Wrapped SOL mint — used to price the wallet's native SOL balance. */
const WRAPPED_SOL = 'So11111111111111111111111111111111111111112';

interface Holding {
  mint: string;
  symbol: string;
  name: string;
  image: string;
  balance: number;
  price: number | null;
  change24h: number | null;
  value: number;
}

async function postJson<T>(url: string, addresses: string[]): Promise<T[]> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addresses }),
  });
  const json = (await res.json()) as { data?: T[]; error?: string };
  if (json.error || !Array.isArray(json.data)) return [];
  return json.data;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export default function PortfolioPage() {
  const { publicKey, connected } = useWallet();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());
  const [watchlistCount] = useState(() => loadWatchlist().length);
  // Lifetime wallet PnL (GET /onchain/wallets/{address}/pnl via the new
  // /api/wallet/[address]/pnl route). Null = the endpoint returned no
  // profile for this wallet — the UI shows "No data", never a guess.
  const [pnl, setPnl] = useState<WalletPnl | null>(null);
  const [pnlLoaded, setPnlLoaded] = useState(false);

  const fetchHoldings = useCallback(async () => {
    if (!publicKey) return;
    setLoading(true);
    setError(null);
    try {
      // Balances are read SERVER-side (/api/wallet/.../balances): public
      // RPCs 403 some browsers, and web3.js turns those 403s into
      // uncaught TypeErrors — the browser must never call the RPC.
      const balancesRes = await fetch(`/api/wallet/${publicKey.toBase58()}/balances`);
      const balancesJson = (await balancesRes.json()) as {
        data?: WalletBalances;
        error?: string;
        message?: string;
      };
      if (balancesJson.error || !balancesJson.data) {
        throw new Error(balancesJson.message || balancesJson.error || 'Failed to load wallet balances');
      }
      const parsed = balancesJson.data.tokens;
      const solBalance = balancesJson.data.solBalance;

      const mints = [WRAPPED_SOL, ...parsed.map((p) => p.mint)];
      const chunks = chunk(mints, 30);
      const priceLists = await Promise.all(chunks.map((c) => postJson<TokenPrice>('/api/prices', c)));
      const metaLists = await Promise.all(chunks.map((c) => postJson<TokenMeta>('/api/tokens', c)));
      const priceByMint = new Map(priceLists.flat().map((p) => [p.address, p]));
      const metaByMint = new Map(metaLists.flat().map((m) => [m.address, m]));

      const rows: Holding[] = [];
      if (solBalance > 0) {
        const price = priceByMint.get(WRAPPED_SOL);
        rows.push({
          mint: WRAPPED_SOL,
          symbol: 'SOL',
          name: 'Solana',
          image: '',
          balance: solBalance,
          price: price?.price_usd ?? null,
          change24h: price?.price_change_percentage_24h ?? null,
          value: (price?.price_usd ?? 0) * solBalance,
        });
      }
      for (const p of parsed) {
        const price = priceByMint.get(p.mint);
        const meta = metaByMint.get(p.mint);
        rows.push({
          mint: p.mint,
          symbol: meta?.symbol || p.mint.slice(0, 4).toUpperCase(),
          name: meta?.name || 'Unknown token',
          image: meta?.image ?? '',
          balance: p.balance,
          price: price?.price_usd ?? null,
          change24h: price?.price_change_percentage_24h ?? null,
          value: (price?.price_usd ?? 0) * p.balance,
        });
      }
      rows.sort((a, b) => b.value - a.value);
      // Wallet PnL is best-effort and independent of balances: a failed
      // or empty PnL must never break the holdings list, so it is
      // fetched in its own try/catch and only ever sets pnl / null.
      try {
        const pnlRes = await fetch(`/api/wallet/${publicKey.toBase58()}/pnl`);
        const pnlJson = (await pnlRes.json()) as { data?: WalletPnl | null; error?: string };
        setPnl(pnlJson.error ? null : (pnlJson.data ?? null));
      } catch {
        setPnl(null);
      } finally {
        setPnlLoaded(true);
      }
      setHoldings(rows);
      setLastUpdated(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portfolio');
    } finally {
      setLoading(false);
    }
  }, [publicKey]);

  useEffect(() => {
    if (!connected) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling fetch: all setState calls happen after the awaited network response, not synchronously.
    void fetchHoldings();
    const interval = setInterval(() => void fetchHoldings(), 60000);
    return () => clearInterval(interval);
  }, [connected, fetchHoldings]);

  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  const priced = holdings.filter((h) => h.change24h !== null && h.value > 0);
  const prevValue = priced.reduce((s, h) => s + h.value / (1 + (h.change24h ?? 0) / 100), 0);
  const changePct = prevValue > 0 ? ((totalValue - prevValue) / prevValue) * 100 : null;
  const change = formatPercent(changePct);
  // PnL profile per token mint (positions are ranked by buy size, up to
  // 50 — a holding absent here simply has no PnL profile).
  const pnlByMint = new Map((pnl?.positions ?? []).map((p) => [p.tokenAddress, p]));

  return (
    <div className="min-h-screen text-text">
      <Header onRefresh={() => void fetchHoldings()} lastUpdated={lastUpdated} watchlistCount={watchlistCount} />
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:space-y-6 sm:px-6">
        <div>
          <p className="section-title">Portfolio</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">My Wallet</h1>
          <p className="mt-1 text-sm text-muted">
            Your holdings, priced live from CoinGecko. Connecting only reads public balances — WatchThis never
            asks for a signature to move funds.
          </p>
        </div>

        {!connected ? (
          <div className="glass-card p-6 text-center sm:p-10">
            <span aria-hidden="true" className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-overlay ring-1 ring-border">
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="6" width="18" height="14" rx="3" />
                <path d="M3 10h18" />
              </svg>
            </span>
            <h2 className="font-display text-xl font-bold">Connect your Solana wallet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-body">
              Connect Phantom, Solflare or Backpack to see your token balances, live prices and total portfolio
              value. Balances are read from the public Solana RPC; your keys never leave your wallet.
            </p>
            <div className="mt-5 flex justify-center">
              <ConnectWalletButton />
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Total value</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight">{formatLargeNumber(totalValue)}</p>
              </div>
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">24h change</p>
                <p
                  className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${
                    change.color === 'green' ? 'text-brand' : change.color === 'red' ? 'text-down' : 'text-muted'
                  }`}
                >
                  {change.text}
                </p>
              </div>
              <div className="stat-card">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Wallet</p>
                <p className="mt-2 break-all font-mono text-sm font-bold text-text">
                  {publicKey ? `${publicKey.toBase58().slice(0, 6)}…${publicKey.toBase58().slice(-4)}` : '—'}
                </p>
                <p className="mt-1 text-sm text-muted">{holdings.length} holding{holdings.length === 1 ? '' : 's'}</p>
              </div>
            </div>

            {pnlLoaded && holdings.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="stat-card">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Realized PnL · lifetime
                  </p>
                  {pnl?.totalRealizedPnlUsd === null || pnl?.totalRealizedPnlUsd === undefined ? (
                    <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-muted">No data</p>
                  ) : (
                    <p
                      className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${pnlToneClass(pnl.totalRealizedPnlUsd)}`}
                    >
                      {formatPnlUsd(pnl.totalRealizedPnlUsd)}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted">
                    {pnl === null
                      ? 'PnL didn’t load — CoinGecko wallet PnL endpoint returned no profile for this wallet.'
                      : 'Closed trades, all tokens, via CoinGecko wallet PnL.'}
                  </p>
                </div>
                <div className="stat-card">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Unrealized PnL · open positions
                  </p>
                  {pnl?.totalUnrealizedPnlUsd === null || pnl?.totalUnrealizedPnlUsd === undefined ? (
                    <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-muted">No data</p>
                  ) : (
                    <p
                      className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${pnlToneClass(pnl.totalUnrealizedPnlUsd)}`}
                    >
                      {formatPnlUsd(pnl.totalUnrealizedPnlUsd)}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted">
                    {pnl === null
                      ? 'PnL didn’t load — CoinGecko wallet PnL endpoint returned no profile for this wallet.'
                      : 'Paper profit/loss on positions still held.'}
                  </p>
                </div>
              </div>
            )}

            {holdings.length > 0 && <AllocationBar holdings={holdings} />}

            {loading && holdings.length === 0 ? (
              <SkeletonTable />
            ) : error ? (
              <div className="flex items-start gap-3 rounded-xl border border-down/30 bg-down/10 p-5" role="alert">
                <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-down/15 text-sm font-bold text-down">!</span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold text-text">Could not load your portfolio</h2>
                  <p className="mt-1 text-sm text-body">{error}</p>
                  <button type="button" onClick={() => void fetchHoldings()} className="btn-primary mt-4">
                    Retry
                  </button>
                </div>
              </div>
            ) : holdings.length === 0 ? (
              <div className="glass-card p-6 text-center">
                <span aria-hidden="true" className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-overlay ring-1 ring-border">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="6" width="18" height="14" rx="3" />
                    <path d="M3 10h18" />
                  </svg>
                </span>
                <p className="font-semibold">No tokens found in this wallet</p>
                <p className="mt-1 text-sm text-muted">
                  This wallet holds no SPL tokens with a balance above zero (and no SOL).
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border bg-surface-2">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-overlay text-[11px] uppercase tracking-[0.12em] text-muted">
                      <th className="px-4 py-3.5 font-semibold">Token</th>
                      <th className="px-4 py-3.5 text-right font-semibold">Balance</th>
                      <th className="px-4 py-3.5 text-right font-semibold">Price</th>
                      <th className="px-4 py-3.5 text-right font-semibold">24h</th>
                      <th className="px-4 py-3.5 text-right font-semibold">Value</th>
                      <th className="px-4 py-3.5 text-right font-semibold">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holdings.map((h) => {
                      const c = formatPercent(h.change24h);
                      return (
                        <tr key={h.mint} className="border-b border-border transition-colors last:border-0 hover:bg-overlay">
                          <td className="px-4 py-4">
                            <Link href={`/token/${h.mint}`} className="flex items-center gap-3 hover:underline">
                              {h.image ? (
                                <Image src={h.image} alt="" width={32} height={32} unoptimized className="h-8 w-8 rounded-full bg-surface-2 object-cover" />
                              ) : (
                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-overlay text-xs font-bold text-body">
                                  {h.symbol[0] ?? '?'}
                                </span>
                              )}
                              <span>
                                <span className="block font-semibold">{h.symbol}</span>
                                <span className="block text-xs text-muted">{h.name}</span>
                              </span>
                            </Link>
                          </td>
                          <td className="px-4 py-4 text-right tabular-nums">
                            {h.balance.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-4 py-4 text-right tabular-nums">{formatPriceFull(h.price)}</td>
                          <td className="px-4 py-4 text-right">
                            <span className={c.color === 'green' ? 'pill-up' : c.color === 'red' ? 'pill-down' : 'pill-flat'}>
                              {c.color === 'green' ? '▲ ' : c.color === 'red' ? '▼ ' : ''}
                              {c.text}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-right font-bold tabular-nums">{formatLargeNumber(h.value)}</td>
                          <td className="px-4 py-4 text-right tabular-nums">
                            <HoldingPnl position={pnlByMint.get(h.mint)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {holdings.length > 0 && (
              <p className="text-xs leading-relaxed text-muted">
                PnL from CoinGecko /onchain/wallets/{'{address}'}/pnl (Analyst plan). Realized =
                closed trades, unrealized = open positions. Tokens without a PnL profile show
                “No data” — no numbers are invented. Allocation counts only holdings with a live
                price.
              </p>
            )}
          </>
        )}

        <Link href="/" className="btn-ghost inline-flex">
          ← Back to Dashboard
        </Link>
      </main>
      <Footer />
    </div>
  );
}
