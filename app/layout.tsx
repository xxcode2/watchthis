import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Background3D } from '@/components/Background3D';
import { BriefProvider } from '@/components/BriefProvider';
import { WalletProvider } from '@/components/WalletProvider';
import { XrayProvider } from '@/components/ApiXray';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'WatchThis - Live Solana Intelligence',
  description:
    'Live intelligence for Solana long-tail tokens powered by CoinGecko data. Real-time trending pools, new launches, and smart-money flows.',
  icons: {
    icon: '/watchthis.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'WatchThis - Live Solana Intelligence',
    description: 'Trending pools, new launches, top movers, and your watchlist - live from CoinGecko.',
    type: 'website',
    images: [{ url: 'https://watch-this-five-lac.vercel.app/watch.png', width: 1774, height: 887, alt: 'WatchThis' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WatchThis - Live Solana Intelligence',
    description: 'Trending pools, new launches, top movers, and your watchlist - live from CoinGecko.',
    images: ['https://watch-this-five-lac.vercel.app/watch.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-ink font-sans text-text antialiased">
        <Background3D />
        <WalletProvider>
          <BriefProvider>
            <XrayProvider>
              <div className="relative z-10 flex min-h-screen flex-col">{children}</div>
            </XrayProvider>
          </BriefProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
