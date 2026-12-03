/**
 * Format price with adaptive decimals
 * Under $0.01: up to 8 significant digits
 * $0.01-$1: 4 decimals
 * Above $1: 2 decimals
 */
export function formatPrice(price: number | undefined): string {
  if (!price || price === 0) return '$0.00';

  if (price < 0.01) {
    // Show up to 8 significant digits for very small prices
    return `$${price.toFixed(8).replace(/\.?0+$/, '')}`;
  } else if (price < 1) {
    return `$${price.toFixed(4).replace(/\.?0+$/, '')}`;
  } else {
    return `$${price.toFixed(2).replace(/\.?0+$/, '')}`;
  }
}

/**
 * Format large numbers with abbreviations
 * 1000000 -> $1.24M
 * 1000000000 -> $3.1B
 */
export function formatLargeNumber(value: number | undefined): string {
  if (!value || value === 0) return '$0';

  const absValue = Math.abs(value);

  if (absValue >= 1e9) {
    return `$${(value / 1e9).toFixed(1).replace(/\.?0+$/, '')}B`;
  } else if (absValue >= 1e6) {
    return `$${(value / 1e6).toFixed(1).replace(/\.?0+$/, '')}M`;
  } else if (absValue >= 1e3) {
    return `$${(value / 1e3).toFixed(1).replace(/\.?0+$/, '')}K`;
  }

  return `$${value.toFixed(2).replace(/\.?0+$/, '')}`;
}

/**
 * Format percentage with sign
 * Positive: green +12.34%
 * Negative: red -5.67%
 */
export function formatPercent(value: number | undefined): {
  text: string;
  color: 'green' | 'red' | 'neutral';
} {
  if (value === undefined || value === null) {
    return { text: 'N/A', color: 'neutral' };
  }

  const sign = value >= 0 ? '+' : '';
  const color = value > 0 ? 'green' : value < 0 ? 'red' : 'neutral';

  return {
    text: `${sign}${value.toFixed(2)}%`,
    color,
  };
}

/**
 * Format relative time
 * 60 seconds ago -> "1m ago"
 * 3600 seconds ago -> "1h ago"
 * 86400 seconds ago -> "1d ago"
 */
export function formatRelativeTime(millisecondsAgo: number): string {
  const seconds = Math.floor(millisecondsAgo / 1000);

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

  return `${Math.floor(seconds / 86400)}d ago`;
}

/**
 * Format absolute time for tooltip
 * new Date() -> "Dec 3, 2026 9:30 PM"
 */
export function formatAbsoluteTime(timestamp: number | Date): string {
  const date = typeof timestamp === 'number' ? new Date(timestamp) : timestamp;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Calculate pool age in minutes from created_at
 */
export function getPoolAgeMinutes(createdAt: string | undefined): number | undefined {
  if (!createdAt) return undefined;
  const created = new Date(createdAt).getTime();
  const now = Date.now();
  return Math.floor((now - created) / 60000);
}

/**
 * Format token name and symbol for display
 */
export function formatTokenName(name: string | undefined, symbol: string | undefined): string {
  if (!name && !symbol) return 'Unknown';
  if (name && symbol) return `${name} (${symbol.toUpperCase()})`;
  return name || symbol?.toUpperCase() || 'Unknown';
}
