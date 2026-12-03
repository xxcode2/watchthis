'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { createWorkingConnection } from '@/lib/rpc';
import { Header } from '@/components/Header';
import { SkeletonTable } from '@/components/Skeleton';
import { formatLargeNumber, formatPercent, formatPrice } from '@/lib/format';
import type { TokenPrice } from '@/lib/types';
import type { TokenMeta } from '@/lib/coingecko';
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

  const fetchHoldings = useCallback(async () => {
    if (!publicKey) return;
    setLoading(true);
    setError(null);
    try {
      // The wallet adapter's connection points at the official public
      // RPC, which 403s for some browsers — probe the endpoint list
      // (PublicNode first) and use the first one that answers.
      const connection = await createWorkingConnection();
      const [lamports, tokenAccounts] = await Promise.all([
        connection.getBalance(publicKey),
        connection.getParsedTokenAccountsByOwner(publicKey, { programId: TOKEN_PROGRAM_ID }),
      ]);

      const parsed: { mint: string; balance: number }[] = [];
      for (const { account } of tokenAccounts.value) {
        const info = account.data.parsed?.info as
          | { mint?: string; tokenAmount?: { uiAmount?: number } }
          | undefined;
        const mint = info?.mint;
        const balance = info?.tokenAmount?.uiAmount;
        if (typeof mint === 'string' && typeof balance === 'number' && balance > 0) {
          parsed.push({ mint, balance });
        }
      }

      const mints = [WRAPPED_SOL, ...parsed.map((p) => p.mint)];
      const chunks = chunk(mints, 30);
      const priceLists = await Promise.all(chunks.map((c) => postJson<TokenPrice>('/api/prices', c)));
      const metaLists = await Promise.all(chunks.map((c) => postJson<TokenMeta>('/api/tokens', c)));
      const priceByMint = new Map(priceLists.flat().map((p) => [p.address, p]));
      const metaByMint = new Map(metaLists.flat().map((m) => [m.address, m]));

      const rows: Holding[] = [];
      const solBalance = lamports / 1_000_000_000;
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

  return (
    <div className="min-h-screen text-[#F3F4F6]">
      <Header onRefresh={() => void fetchHoldings()} lastUpdated={lastUpdated} watchlistCount={watchlistCount} />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="animate-fade-up">
          <p className="section-title">Portfolio</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">My Wallet</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Your holdings, priced live from CoinGecko. Connecting only reads public balances — WatchThis never
            asks for a signature to move funds.
          </p>
        </div>

        {!connected ? (
          <div className="glass-card animate-fade-up p-6 text-center sm:p-10">
            <h2 className="text-xl font-bold">Connect your Solana wallet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#D1D5DB]">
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
                <p className="text-sm text-[#9CA3AF]">Total value</p>
                <p className="mt-2 font-mono text-2xl font-bold">{formatLargeNumber(totalValue)}</p>
              </div>
              <div className="stat-card">
                <p className="text-sm text-[#9CA3AF]">24h change</p>
                <p
                  className={`mt-2 font-mono text-2xl font-bold ${
                    change.color === 'green' ? 'text-[#10B981]' : change.color === 'red' ? 'text-[#EF4444]' : 'text-[#9CA3AF]'
                  }`}
                >
                  {change.text}
                </p>
              </div>
              <div className="stat-card">
                <p className="text-sm text-[#9CA3AF]">Wallet</p>
                <p className="mt-2 break-all font-mono text-sm font-bold text-[#34D399]">
                  {publicKey ? `${publicKey.toBase58().slice(0, 6)}…${publicKey.toBase58().slice(-4)}` : '—'}
                </p>
                <p className="mt-1 text-sm text-[#9CA3AF]">{holdings.length} holding{holdings.length === 1 ? '' : 's'}</p>
              </div>
            </div>

            {loading && holdings.length === 0 ? (
              <SkeletonTable />
            ) : error ? (
              <div className="rounded-xl border border-red-800/60 bg-red-900/20 p-6" role="alert">
                <h2 className="text-lg font-bold">Could not load your portfolio</h2>
                <p className="mt-2 text-[#D1D5DB]">{error}</p>
                <button type="button" onClick={() => void fetchHoldings()} className="btn-primary mt-4">
                  Retry
                </button>
              </div>
            ) : holdings.length === 0 ? (
              <div className="glass-card p-6 text-center">
                <p className="font-semibold">No tokens found in this wallet</p>
                <p className="mt-1 text-sm text-[#9CA3AF]">
                  This wallet holds no SPL tokens with a balance above zero (and no SOL).
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-[#9CA3AF]">
                      <th className="px-4 py-3 font-medium">Token</th>
                      <th className="px-4 py-3 text-right font-medium">Balance</th>
                      <th className="px-4 py-3 text-right font-medium">Price</th>
                      <th className="px-4 py-3 text-right font-medium">24h</th>
                      <th className="px-4 py-3 text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holdings.map((h) => {
                      const c = formatPercent(h.change24h);
                      return (
                        <tr key={h.mint} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <Link href={`/token/${h.mint}`} className="flex items-center gap-3 hover:underline">
                              {h.image ? (
                                <Image src={h.image} alt="" width={32} height={32} unoptimized className="h-8 w-8 rounded-full bg-[#1F2937] object-cover" />
                              ) : (
                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#10B981]/30 to-[#06D6A0]/10 text-xs font-bold text-[#34D399]">
                                  {h.symbol[0] ?? '?'}
                                </span>
                              )}
                              <span>
                                <span className="block font-semibold">{h.symbol}</span>
                                <span className="block text-xs text-[#9CA3AF]">{h.name}</span>
                              </span>
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {h.balance.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{formatPrice(h.price)}</td>
                          <td
                            className={`px-4 py-3 text-right font-semibold ${
                              c.color === 'green' ? 'text-[#10B981]' : c.color === 'red' ? 'text-[#EF4444]' : 'text-[#9CA3AF]'
                            }`}
                          >
                            {c.text}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold">{formatLargeNumber(h.value)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        <Link href="/" className="btn-ghost inline-flex">
          ← Back to Dashboard
        </Link>
      </main>
      <footer className="mt-12 border-t border-white/10 py-6 text-center text-sm text-[#9CA3AF]">
        <p>
          Powered by <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-[#10B981] hover:underline">CoinGecko</a> · Built for the Superteam Earn Long Tail Hackathon
        </p>
      </footer>
    </div>
  );
}
