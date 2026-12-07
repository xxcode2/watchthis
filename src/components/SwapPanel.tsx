'use client';

import { VersionedTransaction } from '@solana/web3.js';
import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConnectWalletButton } from '@/components/ConnectWalletButton';
import { formatPrice } from '@/lib/format';
import type { SwapQuote } from '@/lib/swap';
import type { NormalizedPool } from '@/lib/types';

type SwapStatus = 'idle' | 'building' | 'signing' | 'sending' | 'done' | 'error';

const BUY_CHIPS = ['0.1', '0.5', '1'];
const SELL_CHIPS = [25, 50, 75, 100];

interface BalancesResponse {
  data?: { solBalance?: number; tokens?: { mint: string; balance: number }[] };
  error?: string;
  message?: string;
}

/**
 * On-site swap for this token, powered by Jupiter.
 * Quote + build happen server-side; the wallet signs in the browser;
 * the server broadcasts the signed transaction. WatchThis never holds
 * funds and cannot change a signed transaction.
 */
export function SwapPanel({ pool }: { pool: NormalizedPool }) {
  const { publicKey, connected, signTransaction } = useWallet();
  const token = pool.base_token;
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [buyAmount, setBuyAmount] = useState('0.1');
  const [sellPercent, setSellPercent] = useState(50);
  const [tokenBalance, setTokenBalance] = useState<number | null>(null);
  const [quote, setQuote] = useState<SwapQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [status, setStatus] = useState<SwapStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);
  const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Wallet's balance of this token, for the sell side.
  useEffect(() => {
    if (!connected || !publicKey) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/wallet/${publicKey.toBase58()}/balances`);
        const data = (await response.json()) as BalancesResponse;
        if (cancelled) return;
        const row = data.data?.tokens?.find((t) => t.mint === token.address);
        setTokenBalance(row ? row.balance : 0);
      } catch {
        if (!cancelled) setTokenBalance(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connected, publicKey, token.address]);

  // Debounced quote for the current side + amount. Clearing the previous
  // quote synchronously when the inputs change is intentional here (a
  // stale quote must never be shown as current); same convention as the
  // token page and Screener data effects.
  useEffect(() => {
    if (quoteTimer.current) clearTimeout(quoteTimer.current);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuote(null);
    setQuoteError(null);
    const amountSol = Number(buyAmount);
    if (side === 'buy' && (!Number.isFinite(amountSol) || amountSol <= 0)) return;
    if (side === 'sell' && !publicKey) return;
    quoteTimer.current = setTimeout(() => {
      (async () => {
        setQuoteLoading(true);
        try {
          const params = new URLSearchParams({ address: pool.address, side });
          if (side === 'buy') params.set('amountSol', buyAmount);
          else {
            params.set('percent', String(sellPercent));
            params.set('owner', publicKey!.toBase58());
          }
          const response = await fetch(`/api/swap/quote?${params.toString()}`);
          const data = (await response.json()) as {
            data?: SwapQuote;
            message?: string;
          };
          if (!response.ok || !data.data) {
            setQuoteError(data.message || 'Failed to fetch a quote.');
            return;
          }
          setQuote(data.data);
        } catch (err) {
          setQuoteError(err instanceof Error ? err.message : 'Failed to fetch a quote.');
        } finally {
          setQuoteLoading(false);
        }
      })();
    }, 400);
    return () => {
      if (quoteTimer.current) clearTimeout(quoteTimer.current);
    };
  }, [side, buyAmount, sellPercent, publicKey, pool.address]);

  const reset = useCallback(() => {
    setStatus('idle');
    setError(null);
    setSignature(null);
    setExplorerUrl(null);
  }, []);

  const handleSwap = async () => {
    if (!publicKey || !signTransaction) return;
    setStatus('building');
    setError(null);
    setSignature(null);
    setExplorerUrl(null);
    try {
      const buildResponse = await fetch('/api/swap/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mint: pool.address,
          account: publicKey.toBase58(),
          side,
          amountSol: side === 'buy' ? Number(buyAmount) : undefined,
          percent: side === 'sell' ? sellPercent : undefined,
        }),
      });
      const build = (await buildResponse.json()) as {
        transaction?: string;
        message?: string;
      };
      if (!buildResponse.ok || !build.transaction) {
        throw new Error(build.message || 'Failed to build the trade.');
      }
      setStatus('signing');
      const tx = VersionedTransaction.deserialize(
        Buffer.from(build.transaction, 'base64'),
      );
      const signed = await signTransaction(tx);
      setStatus('sending');
      const sendResponse = await fetch('/api/swap/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signedTransaction: Buffer.from(signed.serialize()).toString('base64'),
        }),
      });
      const sent = (await sendResponse.json()) as {
        data?: { signature: string; explorerUrl: string };
        message?: string;
      };
      if (!sendResponse.ok || !sent.data) {
        throw new Error(sent.message || 'Failed to send the transaction.');
      }
      setSignature(sent.data.signature);
      setExplorerUrl(sent.data.explorerUrl);
      setStatus('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Swap failed.');
      setStatus('error');
    }
  };

  const canSwap =
    connected &&
    !!quote &&
    !quoteLoading &&
    status !== 'building' &&
    status !== 'signing' &&
    status !== 'sending';

  const statusText =
    status === 'building'
      ? 'Building your swap…'
      : status === 'signing'
        ? 'Sign the transaction in your wallet…'
        : status === 'sending'
          ? 'Sending to Solana…'
          : null;

  return (
    <section className="glass-card p-6">
      <h2 className="section-title mb-1">Trade {token.symbol}</h2>
      <p className="mb-4 text-sm text-[#9CA3AF]">
        Swap on Solana via Jupiter. Your wallet signs — WatchThis never holds your funds.
      </p>

      {!connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <ConnectWalletButton />
          <span className="text-sm text-[#9CA3AF]">Connect a wallet to trade.</span>
        </div>
      ) : (
        <>
          <div className="mb-4 flex gap-1 rounded-xl bg-black/30 p-1 ring-1 ring-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setSide('buy');
                reset();
              }}
              className={`min-h-10 flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                side === 'buy' ? 'bg-[#10B981] text-[#06281c] shadow-lg shadow-[#10B981]/20' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => {
                setSide('sell');
                reset();
              }}
              className={`min-h-10 flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                side === 'sell' ? 'bg-[#EF4444] text-white shadow-lg shadow-[#EF4444]/20' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              Sell
            </button>
          </div>

          {side === 'buy' ? (
            <div>
              <label htmlFor="swap-buy-amount" className="text-sm text-[#9CA3AF]">
                Pay (SOL)
              </label>
              <input
                id="swap-buy-amount"
                type="number"
                inputMode="decimal"
                min="0.001"
                max="50"
                step="0.01"
                value={buyAmount}
                onChange={(e) => setBuyAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-lg font-semibold tabular-nums outline-none transition-all focus:border-[#10B981]/60 focus:ring-2 focus:ring-[#10B981]/20"
              />
              <div className="mt-2 flex gap-2">
                {BUY_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBuyAmount(chip)}
                    className="min-h-9 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-[#9CA3AF] transition-colors hover:border-[#10B981] hover:text-white"
                  >
                    {chip} SOL
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <p className="text-sm text-[#9CA3AF]">
                Balance:{' '}
                <span className="font-mono text-white">
                  {tokenBalance === null ? '…' : `${tokenBalance.toLocaleString()} ${token.symbol}`}
                </span>
              </p>
              <div className="mt-2 flex gap-2">
                {SELL_CHIPS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSellPercent(pct)}
                    className={`min-h-9 rounded-full border px-3.5 py-1.5 text-xs transition-colors ${
                      sellPercent === pct
                        ? 'border-[#EF4444] text-white'
                        : 'border-white/10 text-[#9CA3AF] hover:border-[#EF4444] hover:text-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3.5 text-sm">
            {quoteLoading ? (
              <p className="text-[#9CA3AF]">Fetching quote…</p>
            ) : quoteError ? (
              <p className="text-[#EF4444]">{quoteError}</p>
            ) : quote ? (
              <>
                <p>
                  You receive:{' '}
                  <span className="font-mono font-bold text-white">
                    ~{quote.outAmountUi ?? '…'} {side === 'buy' ? token.symbol : 'SOL'}
                  </span>
                </p>
                <p className="mt-1 text-[#9CA3AF]">
                  Price impact: {quote.priceImpactPct === null ? '—' : `${Number(quote.priceImpactPct).toFixed(2)}%`} · Slippage: 2%
                </p>
              </>
            ) : (
              <p className="text-[#9CA3AF]">Enter an amount to see a quote.</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleSwap()}
            disabled={!canSwap}
            className={`mt-4 w-full rounded-xl px-4 py-3 text-sm font-bold transition-all ${
              side === 'buy' ? 'bg-[#10B981] text-[#06281c] hover:brightness-110' : 'bg-[#EF4444] text-white hover:brightness-110'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {status === 'building' || status === 'signing' || status === 'sending'
              ? statusText
              : side === 'buy'
                ? `Buy ${token.symbol}`
                : `Sell ${sellPercent}% ${token.symbol}`}
          </button>

          {status === 'done' && signature && (
            <div className="mt-4 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-sm">
              <p className="font-semibold text-[#34D399]">Swap sent!</p>
              <p className="mt-1 break-all font-mono text-xs text-[#9CA3AF]">{signature}</p>
              {explorerUrl && (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-[#34D399] hover:underline"
                >
                  View on Solscan →
                </a>
              )}
              <button
                type="button"
                onClick={reset}
                className="mt-2 block text-[#9CA3AF] hover:text-white"
              >
                Trade again
              </button>
            </div>
          )}
          {status === 'error' && error && (
            <div className="mt-4 rounded-lg border border-red-800/60 bg-red-900/20 p-3 text-sm text-red-300" role="alert">
              {error}
              <button type="button" onClick={reset} className="ml-2 underline">
                Try again
              </button>
            </div>
          )}
          <p className="mt-3 text-xs text-[#9CA3AF]">
            Price now: {formatPrice(pool.price_usd)} · Always review the transaction in your
            wallet before signing.
          </p>
        </>
      )}
    </section>
  );
}
