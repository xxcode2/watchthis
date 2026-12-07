import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 text-[13px] text-muted sm:grid-cols-3 sm:px-6">
        <div>
          <p className="text-sm font-semibold text-text">WatchThis</p>
          <p className="mt-2">Live Solana Intel — trending tokens, safety checks, and swaps.</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-text">Pages</p>
          <ul className="mt-2 space-y-2">
            <li>
              <Link href="/screener" className="text-text hover:underline">
                Screener
              </Link>
            </li>
            <li>
              <Link href="/watchlist" className="text-text hover:underline">
                Watchlist
              </Link>
            </li>
            <li>
              <Link href="/portfolio" className="text-text hover:underline">
                Portfolio
              </Link>
            </li>
            <li>
              <Link href="/swap" className="text-text hover:underline">
                Swap
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-text">Data</p>
          <p className="mt-2">
            Market data by{' '}
            <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" className="text-text hover:underline">
              CoinGecko
            </a>
          </p>
          <p className="mt-2">Data refreshes every 60 seconds</p>
        </div>
      </div>
    </footer>
  );
}
