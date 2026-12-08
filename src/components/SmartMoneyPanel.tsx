'use client';

import { formatLargeNumber } from '@/lib/format';
import { getSmartMoneyVerdict } from '@/lib/smartmoney';
import type { SmartMoney } from '@/lib/types';

function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

export function SmartMoneyPanel({ data, loading }: { data: SmartMoney | null; loading: boolean }) {
  if (loading) {
    return (
      <section aria-label="Smart money loading" className="glass-card animate-pulse-soft p-5">
        <div className="h-5 w-44 rounded bg-overlay-strong" />
        <div className="mt-3 h-7 w-1/2 rounded bg-overlay-strong" />
        <div className="mt-4 space-y-2">
          <div className="h-4 w-full rounded bg-overlay" />
          <div className="h-4 w-5/6 rounded bg-overlay" />
          <div className="h-4 w-2/3 rounded bg-overlay" />
        </div>
      </section>
    );
  }

  if (!data || data.traders.length === 0) return null;

  const verdict = getSmartMoneyVerdict(data);

  return (
    <section aria-label="Smart money" className="glass-card animate-fade-up p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="section-title">Smart Money</p>
          <h2 className="mt-1 font-display text-lg font-semibold">Who made the most on this token</h2>
        </div>
        <span className="text-xs text-muted">
          Top {data.traders.length} by realized PnL · {data.stillHolding} still holding
        </span>
      </div>

      <p className="mt-3 text-base font-semibold text-text">{verdict.headline}</p>

      <p className="mt-2 text-sm text-body">
        These wallets realized a combined{' '}
        <span className={`font-bold ${data.totalRealizedPnl >= 0 ? 'text-brand' : 'text-down'}`}>
          {formatLargeNumber(data.totalRealizedPnl)}
        </span>{' '}
        on this token.
        {data.stillHolding > 0
          ? ` ${data.stillHolding} of them still hold it — the winners have not all sold.`
          : ' None of them still hold it — the winners have sold.'}
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-[0.12em] text-muted">
              <th className="py-3 pr-2 font-semibold">Wallet</th>
              <th className="px-2 py-3 text-right font-semibold">Realized PnL</th>
              <th className="px-2 py-3 text-right font-semibold">Unrealized PnL</th>
              <th className="px-2 py-3 text-right font-semibold">Buys / Sells</th>
              <th className="py-3 pl-2 text-right font-semibold">Still holds</th>
            </tr>
          </thead>
          <tbody>
            {data.traders.map((t) => (
              <tr key={t.address} className="border-b border-border transition-colors last:border-0 hover:bg-overlay">
                <td className="py-3 pr-2">
                  {t.explorerUrl ? (
                    <a
                      href={t.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-text hover:underline"
                    >
                      {shortAddress(t.address)}
                    </a>
                  ) : (
                    <span className="font-mono">{shortAddress(t.address)}</span>
                  )}
                </td>
                <td
                  className={`px-2 py-3 text-right font-mono font-bold tabular-nums ${
                    t.realizedPnlUsd >= 0 ? 'text-brand' : 'text-down'
                  }`}
                >
                  {formatLargeNumber(t.realizedPnlUsd)}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {t.unrealizedPnlUsd !== null ? formatLargeNumber(t.unrealizedPnlUsd) : '—'}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {t.buyCount} / {t.sellCount}
                </td>
                <td className="py-3 pl-2 text-right">
                  {t.tokenBalance !== null && t.tokenBalance > 0 ? (
                    <span className="text-text">Yes</span>
                  ) : (
                    <span className="text-muted">No</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-muted">
        Source: CoinGecko top traders (Beta). Only tokens created after 1 September 2023 are supported;
        stablecoins and wrapped natives are excluded. Past winners are not a signal to buy.
      </p>
    </section>
  );
}
