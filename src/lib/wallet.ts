import { PublicKey } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { createWorkingConnection } from './rpc';

export interface WalletTokenBalance {
  mint: string;
  balance: number;
}

export interface WalletBalances {
  address: string;
  solBalance: number;
  tokens: WalletTokenBalance[];
}

/**
 * Read a wallet's SOL balance + SPL token accounts. Runs SERVER-side
 * only (used by /api/wallet/[address]/balances): public RPCs 403 some
 * browsers/IPs, and web3.js throws confusing uncaught TypeErrors when
 * they do, so the browser must never call the RPC directly.
 */
export async function getWalletBalances(address: string): Promise<WalletBalances> {
  const publicKey = new PublicKey(address);
  const connection = await createWorkingConnection();
  const [lamports, tokenAccounts] = await Promise.all([
    connection.getBalance(publicKey),
    connection.getParsedTokenAccountsByOwner(publicKey, { programId: TOKEN_PROGRAM_ID }),
  ]);

  const tokens: WalletTokenBalance[] = [];
  for (const { account } of tokenAccounts.value) {
    const info = account.data.parsed?.info as
      | { mint?: string; tokenAmount?: { uiAmount?: number } }
      | undefined;
    const mint = info?.mint;
    const balance = info?.tokenAmount?.uiAmount;
    if (typeof mint === 'string' && typeof balance === 'number' && balance > 0) {
      tokens.push({ mint, balance });
    }
  }

  return { address, solBalance: lamports / 1_000_000_000, tokens };
}
