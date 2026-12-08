import Image from 'next/image';
import Link from 'next/link';

export function Footer() {
  return (
    <footer>
      <div className="gradient-bar h-px w-full" />
      <div className="border-t border-white/5 bg-ink-2/40">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5">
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
              <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted">
                Live Solana Intel — trending tokens, safety checks, and swaps.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-body">
                <span className="live-dot h-2 w-2 rounded-full" />
                <span className="font-mono">Live · refreshes every 60s</span>
              </div>
            </div>
            <div className="lg:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-solana-soft">Explore</p>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <Link href="/screener" className="text-sm text-body transition-colors hover:text-text">
                    Screener
                  </Link>
                </li>
                <li>
                  <Link href="/watchlist" className="text-sm text-body transition-colors hover:text-text">
                    Watchlist
                  </Link>
                </li>
                <li>
                  <Link href="/portfolio" className="text-sm text-body transition-colors hover:text-text">
                    Portfolio
                  </Link>
                </li>
                <li>
                  <Link href="/swap" className="text-sm text-body transition-colors hover:text-text">
                    Swap
                  </Link>
                </li>
              </ul>
            </div>
            <div className="lg:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-solana-soft">Coverage</p>
              <ul className="mt-4 space-y-2.5 text-sm text-body">
                <li>Trending pools</li>
                <li>New launches</li>
                <li>Top movers</li>
                <li>Safety checks</li>
              </ul>
            </div>
            <div className="lg:col-span-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-solana-soft">Project</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a
                    href="https://github.com/xxcode2/watchthis"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-body transition-colors hover:text-text"
                  >
                    Source code on GitHub ↗
                  </a>
                </li>
                <li>
                  <a
                    href="https://solana.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-body transition-colors hover:text-text"
                  >
                    Built on Solana ↗
                  </a>
                </li>
                <li className="text-muted">Superteam Earn · Long Tail hackathon</li>
              </ul>
            </div>
          </div>
          <div className="mt-12 flex flex-col gap-2 border-t border-white/5 pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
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
      </div>
    </footer>
  );
}
