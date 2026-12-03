import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WatchThis - Live Solana Intelligence',
  description:
    'Live intelligence for Solana long-tail tokens powered by CoinGecko data. Real-time trending pools, new launches, and smart-money flows.',
  viewport: 'width=device-width, initial-scale=1',
  icons: {
    icon: '/watchthis.png',
    apple: '/watchthis.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/png" href="/watchthis.png" />
        <link rel="apple-touch-icon" href="/watchthis.png" />
      </head>
      <body className="bg-gradient-to-br from-[#0B0F14] via-[#0F1419] to-[#1a1f2e] text-[#F3F4F6] antialiased">
        <div className="min-h-screen flex flex-col">{children}</div>
      </body>
    </html>
  );
}
