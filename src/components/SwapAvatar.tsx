import Image from 'next/image';
import { useState } from 'react';
import type { NormalizedPool } from '@/lib/types';
import { useReducedMotion } from '@/lib/motion';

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

/**
 * Monogram underneath, logo fading in on top: the monogram shows
 * immediately while the logo is still loading, so the avatar is never
 * an empty dark circle. If the logo fails to load, the monogram stays
 * on its own. Reduced motion skips the fade — the logo appears instantly.
 */
export function SwapAvatar({ pool, size }: { pool: NormalizedPool; size: 28 | 32 | 40 }) {
  const token = pool.base_token;
  const [failed, setFailed] = useState(false);
  // Which image URL has finished loading. Tracked per URL so a new
  // token's logo starts hidden (monogram showing) even if a previous
  // token's logo had already loaded.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const classes = SIZE_CLASSES[size];
  const monogram = (token.symbol?.[0] ?? token.name?.[0] ?? '?').toUpperCase();
  const image = token.image;

  if (!image || failed) {
    return <span className={classes.mono}>{monogram}</span>;
  }

  const loaded = loadedSrc === image;
  return (
    <span className="relative shrink-0">
      <span aria-hidden="true" className={classes.mono}>
        {monogram}
      </span>
      <Image
        src={image}
        alt=""
        width={size}
        height={size}
        unoptimized
        onLoad={() => setLoadedSrc(image)}
        onError={() => setFailed(true)}
        className={`${classes.img} absolute inset-0 ${loaded ? 'opacity-100' : 'opacity-0'} ${
          reducedMotion ? '' : 'transition-opacity duration-300'
        }`}
      />
    </span>
  );
}
