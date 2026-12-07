import { formatPrice } from '@/lib/format';

/**
 * Full-precision price formatting that never shows scientific notation.
 * Tiny positive prices (< $0.000001) render with full decimals, e.g.
 * 0.00000048 -> "$0.00000048" instead of "$4.8e-7". Everything else
 * delegates to formatPrice from '@/lib/format'.
 */
export function formatPriceFull(price: number | undefined | null): string {
  if (price !== undefined && price !== null && Number.isFinite(price) && price > 0 && price < 0.000001) {
    return `$${price.toFixed(10).replace(/\.?0+$/, '')}`;
  }
  return formatPrice(price);
}
