import React from 'react';
import { Loader2 } from 'lucide-react';

interface RouteLoaderProps {
  label?: string;
  compact?: boolean;
}

export const RouteLoader: React.FC<RouteLoaderProps> = ({
  label = 'Loading workspace...',
  compact = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`wc-card flex flex-col items-center justify-center gap-3 ${
        compact
          ? 'h-[540px] sm:h-[620px] xl:h-full xl:min-h-[640px]'
          : 'min-h-[420px]'
      }`}
    >
      <div
        className="flex h-11 w-11 items-center justify-center rounded-2xl"
        style={{
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent-primary)',
        }}
      >
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
      <span
        className="font-mono text-xs font-medium"
        style={{ color: 'var(--text-secondary)' }}
      >
        {label}
      </span>
    </div>
  );
};