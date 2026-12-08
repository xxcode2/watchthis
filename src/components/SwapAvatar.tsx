import Image from 'next/image';
import { useState } from 'react';
import type { NormalizedPool } from '@/lib/types';

const SIZE_CLASSES = {
  28: {
    img: 'h-7 w-7 shrink-0 rounded-full bg-surface-2 object-cover',
    mono: 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-solana/10 text-xs font-bold text-solana-soft ring-1 ring-solana/25',
  },
  32: {
    img: 'h-8 w-8 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border',
    mono: 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-solana/10 text-sm font-bold text-solana-soft ring-1 ring-solana/25',
  },
  40: {
    img: 'h-10 w-10 shrink-0 rounded-full bg-surface-2 object-cover ring-1 ring-border',
    mono: 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-solana/10 text-base font-bold text-solana-soft ring-1 ring-solana/25',
  },
} as const;

/** Monogram fallback for a token logo that fails to load: initial chip, never a broken image. */
export function SwapAvatar({ pool, size }: { pool: NormalizedPool; size: 28 | 32 | 40 }) {
  const token = pool.base_token;
  const [failed, setFailed] = useState(false);
  const classes = SIZE_CLASSES[size];
  if (token.image && !failed) {
    return (
      <Image
        src={token.image}
        alt=""
        width={size}
        height={size}
        unoptimized
        onError={() => setFailed(true)}
        className={classes.img}
      />
    );
  }
  return (
    <span className={classes.mono}>
      {(token.symbol?.[0] ?? token.name?.[0] ?? '?').toUpperCase()}
    </span>
  );
}
