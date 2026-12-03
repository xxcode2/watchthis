import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TailScope - Live Solana Intelligence',
  description:
    'Live intelligence for Solana long-tail tokens powered by CoinGecko data. Real-time trending pools, new launches, and smart-money flows.',
  viewport: 'width=device-width, initial-scale=1',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#0B0F14] text-[#F3F4F6] antialiased">
        <div className="min-h-screen flex flex-col">{children}</div>
      </body>
    </html>
  );
}
