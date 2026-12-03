'use client';

import { useEffect, useState } from 'react';
import { formatRelativeTime, formatAbsoluteTime } from '@/lib/format';

interface LastUpdatedProps {
  lastUpdated: number;
}

export function LastUpdated({ lastUpdated }: LastUpdatedProps) {
  const [displayTime, setDisplayTime] = useState<string>('');
  const [tooltipTime, setTooltipTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = Date.now();
      const ago = now - lastUpdated;
      setDisplayTime(formatRelativeTime(ago));
      setTooltipTime(formatAbsoluteTime(lastUpdated));
    };

    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  return (
    <div
      className="text-xs text-[#9CA3AF] cursor-help"
      title={`Updated at ${tooltipTime}`}
    >
      Updated {displayTime}
    </div>
  );
}
