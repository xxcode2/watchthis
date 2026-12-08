import Image from 'next/image';
import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-border bg-white/[0.02]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Image
                src="/watchthis.png"
                alt="WatchThis logo"
                width={512}
                height={512}
                className="h-8 w-8"
              />
              <span className="font-display text-base font-bold tracking-tight text-text">WatchThis</span>
            </div>
            <p className="mt-3 text-[13px] text-muted">
              Live Solana Intel — trending tokens, safety checks, and swaps.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Pages</p>
            <ul className="mt-3 space-y-2">
              <li>
                <Link href="/screener" className="text-sm text-body hover:text-text">
                  Screener
                </Link>
              </li>
              <li>
                <Link href="/watchlist" className="text-sm text-body hover:text-text">
                  Watchlist
                </Link>
              </li>
              <li>
                <Link href="/portfolio" className="text-sm text-body hover:text-text">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/swap" className="text-sm text-body hover:text-text">
                  Swap
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Data</p>
            <p className="mt-3 text-sm text-body">
              Market data by{' '}
              <a
                href="https://www.coingecko.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-text hover:underline"
              >
                CoinGecko
              </a>
            </p>
            <p className="mt-2 text-[13px] text-muted">Data refreshes every 60 seconds</p>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted">
          <p>© 2026 WatchThis</p>
          <p>
            Market data by{' '}
            <a
              href="https://www.coingecko.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-text hover:underline"
            >
              CoinGecko
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
