import type { WalletPnlPosition } from '@/lib/coingecko';
import { formatLargeNumber } from '@/lib/format';

/** Format a USD PnL with an explicit sign: +$1.23K / -$45.67 / $0. */
export function formatPnlUsd(value: number): string {
  const abs = formatLargeNumber(Math.abs(value));
  if (value > 0) return `+${abs}`;
  if (value < 0) return `-${abs}`;
  return abs;
}

/** Green for profit, red for loss, muted for flat — same tones as the
 * 24h change pills elsewhere on this page. */
export function pnlToneClass(value: number): string {
  if (value > 0) return 'text-brand';
  if (value < 0) return 'text-down';
  return 'text-muted';
}

/**
 * Realized + unrealized PnL for one holding, from the wallet PnL
 * profile (GET /onchain/wallets/{address}/pnl). A null unrealized
 * means the position is fully sold (no open position in this token).
 *
 * Renders "No data" — never an invented number — when the wallet has
 * no PnL profile for this token (endpoint returned nothing for it, or
 * the wallet PnL call failed). The caller passes `undefined` in that
 * case; the component must not guess.
 */
export function HoldingPnl({ position }: { position: WalletPnlPosition | null | undefined }) {
  if (!position) {
    return <span className="text-muted">No data</span>;
  }
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span className={pnlToneClass(position.realizedPnlUsd)} title="Realized PnL (closed trades)">
        {formatPnlUsd(position.realizedPnlUsd)}
        <span className="ml-1 text-xs font-normal text-muted">realized</span>
      </span>
      {position.unrealizedPnlUsd === null ? (
        <span className="text-xs text-muted">— unrealized (sold)</span>
      ) : (
        <span
          className={pnlToneClass(position.unrealizedPnlUsd)}
          title="Unrealized PnL (open position)"
        >
          {formatPnlUsd(position.unrealizedPnlUsd)}
          <span className="ml-1 text-xs font-normal text-muted">unrealized</span>
        </span>
      )}
    </span>
  );
}
