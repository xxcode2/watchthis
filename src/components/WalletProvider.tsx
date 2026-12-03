'use client';

import { ConnectionProvider, WalletProvider as SolanaWalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { useMemo, type ReactNode } from 'react';
import '@solana/wallet-adapter-react-ui/styles.css';

const RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';

/**
 * Solana wallet context for the whole app. Read-only by default:
 * connecting a wallet only lets WatchThis read public balances.
 * Nothing here ever asks for a signature to move funds.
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
