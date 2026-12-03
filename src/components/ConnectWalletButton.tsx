'use client';

import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';

/**
 * Wallet connect button. Rendered with ssr:false from the Header so the
 * adapter's modal code never runs during server rendering.
 */
export function ConnectWalletButton() {
  return <WalletMultiButton />;
}
