/**
 * Live chart embeds: drop-in iframes for newsletters and blogs.
 *
 * The embed page lives at /embed/token/{poolAddress} and renders the same
 * PriceChart / HoldersChart components as the token page, so the chart
 * stays live after publishing — the embedder needs no API key and no
 * JavaScript, just the iframe. The iframe document is same-origin with
 * the API routes it fetches, so no CORS setup is needed, and the site
 * sets no X-Frame-Options header, so any site may frame it.
 */

export type EmbedChart = 'all' | 'price' | 'holders';

export const EMBED_CHART_OPTIONS: { value: EmbedChart; label: string; height: number }[] = [
  { value: 'all', label: 'Price + holders', height: 680 },
  { value: 'price', label: 'Price only', height: 440 },
  { value: 'holders', label: 'Holders only', height: 440 },
];

/** 'all' unless the value is exactly 'price' or 'holders'. */
export function parseEmbedChart(value: string | string[] | undefined): EmbedChart {
  if (value === 'price' || value === 'holders') return value;
  return 'all';
}

export function embedHeight(chart: EmbedChart): number {
  return EMBED_CHART_OPTIONS.find((o) => o.value === chart)?.height ?? 680;
}

/** The exact iframe snippet a writer pastes into their page. */
export function buildEmbedSnippet(origin: string, poolAddress: string, chart: EmbedChart, symbol: string): string {
  const cleanOrigin = origin.replace(/\/$/, '');
  return `<iframe src="${cleanOrigin}/embed/token/${poolAddress}?chart=${chart}" width="100%" height="${embedHeight(chart)}" frameborder="0" title="WatchThis live chart: ${symbol}"></iframe>`;
}
