'use client';

import { useCallback, useState } from 'react';
import { EMBED_CHART_OPTIONS, buildEmbedSnippet, type EmbedChart } from '@/lib/embeds';

/**
 * "Embed chart" on the token page: lets a writer pick which chart to
 * embed (price + holders, price only, holders only) and copies the exact
 * iframe snippet. Same clipboard-with-fallback pattern as the Blink copy
 * button on this page.
 */
export function EmbedSnippet({ poolAddress, symbol }: { poolAddress: string; symbol: string }) {
  const [open, setOpen] = useState(false);
  const [chart, setChart] = useState<EmbedChart>('all');
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://watch-this-five-lac.vercel.app';
  const snippet = buildEmbedSnippet(origin, poolAddress, chart, symbol);

  const copySnippet = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      const input = document.createElement('input');
      input.value = snippet;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    globalThis.setTimeout(() => setCopied(false), 2000);
  }, [snippet]);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="btn-ghost min-h-11"
        title="Get an iframe snippet to embed this live chart in a newsletter or blog"
      >
        {open ? 'Hide embed code' : 'Embed chart'}
      </button>
      {open && (
        <div className="glass-card mt-3 p-4">
          <p className="text-sm text-body">
            Drop this into any newsletter or blog — the chart stays live after publishing, no API key needed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Embed chart choice">
            {EMBED_CHART_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="tab"
                aria-selected={chart === o.value}
                onClick={() => setChart(o.value)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
                  chart === o.value
                    ? 'bg-brand text-on-brand shadow-lg shadow-brand/30'
                    : 'bg-overlay text-muted hover:bg-overlay-strong hover:text-text'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-ink-2 p-3 font-mono text-xs leading-relaxed text-body">
            {snippet}
          </pre>
          <button type="button" onClick={() => void copySnippet()} className="btn-primary mt-3">
            {copied ? 'Embed code copied!' : 'Copy embed code'}
          </button>
        </div>
      )}
    </div>
  );
}
