'use client';

import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { VersionedTransaction } from '@solana/web3.js';
import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SwapAvatar } from '@/components/SwapAvatar';
import { formatPriceFull } from '@/components/display-format';
import { formatPercent } from '@/lib/format';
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
  const { setVisible } = useWalletModal();
  const token = pool.base_token;
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [buyAmount, setBuyAmount] = useState('0.1');
  const [sellPercent, setSellPercent] = useState(50);
  const [tokenBalance, setTokenBalance] = useState<number | null>(null);
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [quote, setQuote] = useState<SwapQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [status, setStatus] = useState<SwapStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Wallet's balances, for the "You pay" box (SOL on the buy side,
  // this token on the sell side). Read from the same balances response.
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
        setSolBalance(data.data?.solBalance ?? null);
      } catch {
        if (!cancelled) {
          setTokenBalance(null);
          setSolBalance(null);
        }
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

  const copySignature = useCallback(async () => {
    if (!signature) return;
    try {
      await navigator.clipboard.writeText(signature);
      setCopied(true);
    } catch {
      /* Clipboard unavailable — leave the button as-is. */
    }
  }, [signature]);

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

  // Sell side: the amount being sold, derived for display only from the
  // wallet's token balance and the selected percent (the quote API takes
  // the percent, not an amount).
  const sellAmount = tokenBalance === null ? null : (tokenBalance * sellPercent) / 100;

  const { text: changeText, color: changeColor } = formatPercent(pool.price_change_percentage_24h);

  // Price impact coloring: green <1%, amber 1–5%, red >5%. Null impact
  // (unknown) renders uncolored.
  const impact =
    quote?.priceImpactPct === null || quote?.priceImpactPct === undefined
      ? null
      : Number(quote.priceImpactPct);
  const impactColor =
    impact === null || Number.isNaN(impact)
      ? 'text-text'
      : impact < 1
        ? 'text-brand'
        : impact <= 5
          ? 'text-amber'
          : 'text-down';
  const highImpact = impact !== null && !Number.isNaN(impact) && impact > 5;

  const busy = status === 'building' || status === 'signing' || status === 'sending';
  const buyAmountValid = Number.isFinite(Number(buyAmount)) && Number(buyAmount) > 0;
  // Honest disabled label: say why the trade cannot run yet instead of
  // showing "Buy/Sell" on a dead button. The enable logic (canSwap)
  // is unchanged.
  const ctaLabel = !connected
    ? 'Connect wallet to swap'
    : busy
    ? (statusText ?? 'Working…')
    : quoteLoading
      ? 'Fetching quote…'
      : !quote
        ? quoteError
          ? 'Quote unavailable'
          : !buyAmountValid && side === 'buy'
            ? 'Enter an amount'
            : 'Fetching quote…'
        : side === 'buy'
          ? `Buy ${token.symbol}`
          : `Sell ${token.symbol}`;

  return (
    <section className="w-full rounded-2xl border border-border bg-surface-2 p-4">
      <div className="mb-4 flex items-center gap-3">
        <SwapAvatar pool={pool} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-text">{token.symbol.toUpperCase()}</p>
          <p className="truncate text-xs text-muted">{token.name}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-sm font-semibold tabular-nums text-text">
            {formatPriceFull(pool.price_usd)}
          </p>
          <p
            className={`font-mono text-xs font-semibold tabular-nums ${
              changeColor === 'green' ? 'text-brand' : changeColor === 'red' ? 'text-down' : 'text-muted'
            }`}
          >
            {changeText}
          </p>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">
        Swap on Solana via Jupiter. Your wallet signs — WatchThis never holds your funds.
      </p>

      {/* The full panel renders while disconnected too: buy quotes are
          live without a wallet, and the CTA below opens the wallet modal
          instead of trading. Execution stays locked until a wallet
          connects (canSwap is unchanged). */}
          {/* Sliding indicator (same glide as the Market tabs): the pill
              slides between Buy/Sell instead of the background snapping.
              Indicator width/offset are pure calc — the two buttons are
              equal flex-1 halves of the padded container. */}
          <div className="relative mb-4 flex gap-1 rounded-[10px] bg-overlay p-1">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%_-_6px)] rounded-lg transition-all duration-300 ease-out ${
                side === 'buy' ? 'translate-x-0 bg-gradient-to-r from-solana to-solana-green' : 'translate-x-[calc(100%_+_4px)] bg-down'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                setSide('buy');
                reset();
              }}
              className={`relative z-10 min-h-10 flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                side === 'buy' ? 'text-on-brand' : 'text-muted hover:text-text'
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
              className={`relative z-10 min-h-10 flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                side === 'sell' ? 'text-white' : 'text-muted hover:text-text'
              }`}
            >
              Sell
            </button>
          </div>

          <div className="rounded-xl bg-overlay p-3.5">
            <div className="flex items-center justify-between gap-2">
              {side === 'buy' ? (
                <label htmlFor="swap-buy-amount" className="text-xs text-muted">
                  You pay
                </label>
              ) : (
                <p className="text-xs text-muted">You pay</p>
              )}
              <span className="text-xs text-muted">
                {!connected ? (
                  'Connect wallet to see balance'
                ) : (
                  <>
                    Balance:{' '}
                    <span className="font-mono tabular-nums text-body">
                      {side === 'buy'
                        ? solBalance === null
                          ? '…'
                          : `${solBalance.toLocaleString('en-US', { maximumFractionDigits: 4 })} SOL`
                        : tokenBalance === null
                          ? '…'
                          : `${tokenBalance.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${token.symbol}`}
                    </span>
                  </>
                )}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              {side === 'buy' ? (
                // type="text" (not "number") on purpose: a number input is
                // rendered by the browser in the OS locale, so "0.1"
                // showed as "0,1" for comma-decimal locales while the
                // quick chips read "0.1 SOL". A text input always shows
                // the exact string, dot separator, locale-independent.
                // Commas typed or pasted in are normalized to dots; the
                // amount sent to the quote/build APIs is unchanged
                // (Number(buyAmount)).
                <input
                  id="swap-buy-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={buyAmount}
                  onChange={(e) => setBuyAmount(e.target.value.replace(/,/g, '.'))}
                  className="min-w-0 flex-1 border-0 bg-transparent p-0 text-2xl font-bold tabular-nums text-text outline-none placeholder-muted"
                />
              ) : (
                <p className="min-w-0 flex-1 truncate text-2xl font-bold tabular-nums text-text">
                  {!connected
                    ? '—'
                    : sellAmount === null
                      ? '…'
                      : sellAmount.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                </p>
              )}
              <span className="shrink-0 text-base font-semibold text-muted">
                {side === 'buy' ? 'SOL' : token.symbol}
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-2">
            {side === 'buy'
              ? BUY_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBuyAmount(chip)}
                    className={`min-h-9 rounded-full border bg-overlay px-3.5 py-1.5 text-xs transition-all duration-200 hover:-translate-y-0.5 ${
                      buyAmount === chip ? 'border-text bg-overlay-strong text-text' : 'border-border text-muted hover:text-text'
                    }`}
                  >
                    {chip} SOL
                  </button>
                ))
              : SELL_CHIPS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSellPercent(pct)}
                    className={`min-h-9 rounded-full border bg-overlay px-3.5 py-1.5 text-xs transition-all duration-200 hover:-translate-y-0.5 ${
                      sellPercent === pct ? 'border-text bg-overlay-strong text-text' : 'border-border text-muted hover:text-text'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
          </div>

          <div className="my-3 flex items-center">
            <div className="h-px flex-1 bg-border" />
            <button
              type="button"
              onClick={() => {
                setSide(side === 'buy' ? 'sell' : 'buy');
                reset();
              }}
              aria-label={side === 'buy' ? 'Switch to sell' : 'Switch to buy'}
              className="mx-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-body transition-all duration-300 hover:text-text"
            >
              {/* Down arrow that flips 180° on side change (the old ⇄
                  glyph looks identical rotated, so the turn was invisible). */}
              <svg
                className={`h-4 w-4 transition-transform duration-300 ease-out ${
                  side === 'sell' ? 'rotate-180' : ''
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14" />
                <path d="m6 13 6 6 6-6" />
              </svg>
            </button>
            <div className="h-px flex-1 bg-border" />
          </div>

          <div className="flex min-h-36 flex-col justify-center rounded-xl border border-border bg-ink-2 p-3.5 text-[13px]">
            {quoteLoading ? (
              <div className="space-y-3" aria-label="Fetching quote">
                <div className="h-3 w-24 animate-shimmer rounded bg-overlay" />
                <div className="h-8 w-3/4 animate-shimmer rounded bg-overlay" />
                <div className="h-px bg-border" />
                <div className="space-y-2.5">
                  <div className="h-3 w-full animate-shimmer rounded bg-overlay" />
                  <div className="h-3 w-5/6 animate-shimmer rounded bg-overlay" />
                  <div className="h-3 w-2/3 animate-shimmer rounded bg-overlay" />
                </div>
              </div>
            ) : quoteError ? (
              <p className="text-down">{quoteError}</p>
            ) : quote ? (
              <div>
                <p className="text-xs text-muted">You receive</p>
                <p className="mt-1 break-all text-[28px] font-bold leading-tight tabular-nums text-text">
                  ~{quote.outAmountUi ?? '…'} {side === 'buy' ? token.symbol : 'SOL'}
                </p>
                <div className="mt-3 divide-y divide-border border-t border-border">
                  <p className="flex items-center justify-between gap-3 py-1.5">
                    <span className="text-muted">Price</span>
                    <span className="text-right font-medium tabular-nums text-text">
                      {formatPriceFull(pool.price_usd)}
                    </span>
                  </p>
                  <p className="flex items-center justify-between gap-3 py-1.5">
                    <span className="text-muted">Price impact</span>
                    <span className={`text-right font-medium tabular-nums ${impactColor}`}>
                      {quote.priceImpactPct === null ? '—' : `${Number(quote.priceImpactPct).toFixed(2)}%`}
                    </span>
                  </p>
                  <p className="flex items-center justify-between gap-3 py-1.5">
                    <span className="text-muted">Slippage</span>
                    <span className="text-right font-medium tabular-nums text-text">
                      {quote.slippageBps / 100}%
                    </span>
                  </p>
                </div>
                {highImpact && (
                  <p className="mt-2 text-xs font-medium text-amber">
                    High price impact — you may receive much less than expected.
                  </p>
                )}
              </div>
            ) : !connected && side === 'sell' ? (
              // Sell quotes need the wallet's token balance, so there is
              // no honest number to show here until a wallet connects.
              <p className="text-muted">
                Connect a wallet to see your {token.symbol} balance and get a sell quote.
              </p>
            ) : (
              <p className="text-muted">Enter an amount to see a quote.</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              // Disconnected: the CTA opens the wallet modal instead of
              // trading. Connected: the unchanged swap flow runs, gated
              // by canSwap.
              if (!connected) setVisible(true);
              else void handleSwap();
            }}
            disabled={connected && !canSwap}
            className={`btn-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold transition-all duration-200 ${
              side === 'buy' ? 'bg-gradient-to-r from-solana to-solana-green text-white' : 'bg-down text-white'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {connected && (busy || quoteLoading) && (
              <span
                className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
            )}
            {ctaLabel}
          </button>

          {status === 'done' && signature && (
            <div className="animate-fade-up mt-4 rounded-xl border border-brand/25 bg-brand/10 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-brand">
                <svg
                  className="h-5 w-5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="m8.5 12.5 2.5 2.5 5-5.5" />
                </svg>
                Swap sent!
              </p>
              {quote && (
                <p className="mt-1.5 text-xs text-muted">
                  {side === 'buy'
                    ? `Bought ~${quote.outAmountUi ?? '…'} ${token.symbol} for ${buyAmount} SOL`
                    : `Sold ${sellPercent}% of your ${token.symbol} (~${quote.outAmountUi ?? '…'} SOL)`}
                </p>
              )}
              <p className="mt-1 flex items-center gap-2 font-mono text-xs text-muted">
                <span className="min-w-0 truncate">
                  {signature.slice(0, 6)}…{signature.slice(-4)}
                </span>
                <button
                  type="button"
                  onClick={() => void copySignature()}
                  className="shrink-0 font-sans text-xs font-semibold text-text hover:underline"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </p>
              {explorerUrl && (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-text hover:underline"
                >
                  View on Solscan →
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  reset();
                  setCopied(false);
                }}
                className="mt-2 block text-muted transition-colors hover:text-text"
              >
                Trade again
              </button>
            </div>
          )}
          {status === 'error' && error && (
            <div className="mt-4 rounded-lg border border-down/30 bg-down/10 p-3 text-sm" role="alert">
              <span className="text-text">{error}</span>
              <button type="button" onClick={reset} className="ml-2 text-text underline">
                Try again
              </button>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            Price now: {formatPriceFull(pool.price_usd)} · Always review the transaction in your
            wallet before signing.
          </p>
    </section>
  );
}
