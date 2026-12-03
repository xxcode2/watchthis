export function formatPrice(price: number | undefined | null): string {
  if (price === undefined || price === null || !Number.isFinite(price) || price === 0) {
    return '$0.00';
  }
  if (price < 0.000001) {
    // Too small for fixed decimals: use significant digits instead of $0.00.
    return `$${price.toPrecision(2)}`;
  }
  if (price < 0.01) {
    return `$${price.toFixed(8).replace(/\.?0+$/, '')}`;
  }
  if (price < 1) {
    return `$${price.toFixed(4).replace(/\.?0+$/, '')}`;
  }
  return `$${price.toFixed(2)}`;
}

export function formatLargeNumber(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value) || value === 0) {
    return '$0';
  }
  const absValue = Math.abs(value);
  if (absValue >= 1e9) return `$${(value / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (absValue >= 1e6) return `$${(value / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (absValue >= 1e3) return `$${(value / 1e3).toFixed(1).replace(/\.?0+$/, '')}K`;
  return `$${value.toFixed(2).replace(/\.?0+$/, '')}`;
}

export function formatPercent(value: number | undefined | null): {
  text: string;
  color: 'green' | 'red' | 'neutral';
} {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return { text: 'N/A', color: 'neutral' };
  }
  const sign = value >= 0 ? '+' : '';
  const color = value > 0 ? 'green' : value < 0 ? 'red' : 'neutral';
  return { text: `${sign}${value.toFixed(2)}%`, color };
}

export function formatRelativeTime(millisecondsAgo: number): string {
  const seconds = Math.max(0, Math.floor(millisecondsAgo / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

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

export function getPoolAgeMinutes(createdAt: string | undefined): number | undefined {
  if (!createdAt) return undefined;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return undefined;
  return Math.max(0, Math.floor((Date.now() - created) / 60000));
}

export function formatAge(createdAt: string | undefined): string {
  const minutes = getPoolAgeMinutes(createdAt);
  if (minutes === undefined) return 'N/A';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${Math.floor(minutes / 1440)}d`;
}

export function formatTokenName(name: string | undefined, symbol: string | undefined): string {
  if (!name && !symbol) return 'Unknown';
  if (name && symbol) return `${name} (${symbol.toUpperCase()})`;
  return name || symbol?.toUpperCase() || 'Unknown';
}
