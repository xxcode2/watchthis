'use client';

import { ConnectionProvider, WalletProvider as SolanaWalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { useMemo, type ReactNode } from 'react';
import '@solana/wallet-adapter-react-ui/styles.css';
import { getRpcEndpoints } from '@/lib/rpc';

const RPC_URL = getRpcEndpoints()[0];

/**
 * Solana wallet context for the whole app. Connecting a wallet lets
 * WatchThis read public balances and, on the token page, sign swaps:
 * the user reviews and signs every transaction in their own wallet,
 * and WatchThis never holds funds or moves them without a signature.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  // Phantom + Solflare explicitly; other Wallet Standard wallets
  // (Backpack, etc.) are auto-detected by the adapter's standard support.
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    [],
  );

  return (
    <ConnectionProvider endpoint={RPC_URL}>
      <SolanaWalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
}
