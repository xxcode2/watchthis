import Link from 'next/link';
import { formatPercent, formatPrice } from '@/lib/format';

export type TickerItem = {
  pool: string;
  symbol: string;
  name: string;
  change24h: number | null;
  price: number | null;
};

function TickerEntry({ item }: { item: TickerItem }) {
  const change = formatPercent(item.change24h);
  const changeClass =
    change.color === 'green' ? 'text-brand' : change.color === 'red' ? 'text-down' : 'text-muted';
  return (
    <Link
      href={`/token/${item.pool}`}
      className="flex shrink-0 items-center gap-2 px-4 py-1.5 text-xs transition-colors hover:text-text"
      title={item.name}
    >
      <span className="font-bold text-text">{item.symbol.toUpperCase()}</span>
      <span className="tabular-nums text-body">{formatPrice(item.price)}</span>
      <span className={`font-semibold tabular-nums ${changeClass}`}>{change.text}</span>
    </Link>
  );
}

/**
 * Ticker tape: a seamless marquee of token prices / 24h changes.
 * Data comes in via props only — this component never fetches.
 * The track renders the list twice (second copy aria-hidden) so the
 * -50% translateX loop in .animate-marquee has no visible seam.
 * Hover pauses the scroll via the .ticker-tape parent class (see
 * globals.css). Duration scales with item count so speed stays even.
 */
export function TickerTape({ items }: { items: TickerItem[] }) {
  if (items.length === 0) return null;

  const duration = Math.max(30, items.length * 4);

  return (
    <div className="ticker-tape overflow-hidden border-y border-border bg-ink">
      <div
        className="animate-marquee flex w-max whitespace-nowrap"
        style={{ animationDuration: `${duration}s` }}
      >
        {items.map((item) => (
          <TickerEntry key={item.pool} item={item} />
        ))}
        <div aria-hidden="true" className="contents">
          {items.map((item) => (
            <TickerEntry key={`dup-${item.pool}`} item={item} />
          ))}
        </div>
      </div>
    </div>
  );
}
