'use client';

import { useEffect, useState, useRef } from 'react';
import { SkeletonChart } from './Skeleton';

interface OhlcvCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface PriceChartProps {
  poolAddress: string;
}

export function PriceChart({ poolAddress }: PriceChartProps) {
  const [timeframe, setTimeframe] = useState<'day' | 'week'>('day');
  const [candles, setCandles] = useState<OhlcvCandle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchChart = async (tf: 'day' | 'week') => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/chart/${poolAddress}?timeframe=${tf}`);
      const data = await response.json();

      if (data.error) {
        setError('Chart data unavailable');
        setCandles([]);
        return;
      }

      setCandles(data.data || []);
    } catch (err) {
      setError('Failed to load chart');
      setCandles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChart(timeframe);
  }, [poolAddress, timeframe]);

  if (loading) {
    return <SkeletonChart />;
  }

  if (error || candles.length === 0) {
    return (
      <div className="bg-[#111827] border border-[#1F2937] rounded-lg p-6 h-80 flex items-center justify-center">
        <p className="text-[#9CA3AF]">
          {error || 'Chart data not available. Live prices above are real-time.'}
        </p>
      </div>
    );
  }

  // Find min and max for scaling
  const minPrice = Math.min(...candles.map((c) => Math.min(c.open, c.high, c.low, c.close)));
  const maxPrice = Math.max(...candles.map((c) => Math.max(c.open, c.high, c.low, c.close)));
  const range = maxPrice - minPrice;
  const padding = range * 0.1;

  const chartMinY = minPrice - padding;
  const chartMaxY = maxPrice + padding;
  const chartHeight = 300;
  const chartWidth = Math.max(600, candles.length * 20);

  const scaleX = (index: number) => (index / (candles.length - 1 || 1)) * (chartWidth - 60);
  const scaleY = (price: number) => chartHeight - ((price - chartMinY) / (chartMaxY - chartMinY)) * chartHeight;

  return (
    <div className="bg-[#111827] border border-[#1F2937] rounded-lg p-6">
      <div className="flex justify-between items-center mb-4">
        <div className="flex gap-2">
          <button
            onClick={() => setTimeframe('day')}
            className={`px-3 py-1 rounded text-sm font-semibold transition-colors ${
              timeframe === 'day'
                ? 'bg-[#10B981] text-[#0B0F14]'
                : 'bg-[#0F1419] text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            24H
          </button>
          <button
            onClick={() => setTimeframe('week')}
            className={`px-3 py-1 rounded text-sm font-semibold transition-colors ${
              timeframe === 'week'
                ? 'bg-[#10B981] text-[#0B0F14]'
                : 'bg-[#0F1419] text-[#9CA3AF] hover:text-[#F3F4F6]'
            }`}
          >
            7D
          </button>
        </div>
        <p className="text-xs text-[#9CA3AF]">
          {candles.length} candles • {timeframe === 'day' ? '1h' : '4h'} intervals
        </p>
      </div>

      <div
        ref={containerRef}
        className="overflow-x-auto bg-[#0F1419] rounded p-4"
        style={{ minHeight: '350px' }}
      >
        <svg width={chartWidth} height={chartHeight + 40} style={{ display: 'block' }}>
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = scaleY(chartMinY + (chartMaxY - chartMinY) * ratio);
            const price = chartMinY + (chartMaxY - chartMinY) * ratio;
            return (
              <g key={`grid-${ratio}`}>
                <line
                  x1="30"
                  y1={y}
                  x2={chartWidth - 20}
                  y2={y}
                  stroke="#1F2937"
                  strokeWidth="0.5"
                />
                <text
                  x="5"
                  y={y + 4}
                  fontSize="10"
                  fill="#9CA3AF"
                  textAnchor="end"
                >
                  ${price.toFixed(price < 0.01 ? 6 : price < 1 ? 4 : 2)}
                </text>
              </g>
            );
          })}

          {/* Candles */}
          {candles.map((candle, idx) => {
            const x = scaleX(idx) + 30;
            const bodyOpen = scaleY(candle.open);
            const bodyClose = scaleY(candle.close);
            const wickHigh = scaleY(candle.high);
            const wickLow = scaleY(candle.low);

            const isGreen = candle.close >= candle.open;
            const color = isGreen ? '#10B981' : '#EF4444';
            const bodyTop = Math.min(bodyOpen, bodyClose);
            const bodyHeight = Math.abs(bodyClose - bodyOpen) || 1;

            return (
              <g key={`candle-${idx}`}>
                {/* Wick */}
                <line x1={x} y1={wickHigh} x2={x} y2={wickLow} stroke={color} strokeWidth="1" />
                {/* Body */}
                <rect
                  x={x - 3}
                  y={bodyTop}
                  width="6"
                  height={bodyHeight}
                  fill={color}
                  opacity="0.8"
                />
              </g>
            );
          })}

          {/* X-axis label */}
          <text x={chartWidth / 2} y={chartHeight + 25} fontSize="12" fill="#9CA3AF" textAnchor="middle">
            {timeframe === 'day' ? 'Last 24 hours' : 'Last 7 days'}
          </text>
        </svg>
      </div>

      <p className="text-xs text-[#9CA3AF] mt-4 text-center">
        📊 Candlestick chart powered by CoinGecko OHLCV data
      </p>
    </div>
  );
}
