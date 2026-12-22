import React from 'react';

/** Placeholder shown while a page's code or data loads. */
export const PageSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="w-full p-4 space-y-3 animate-pulse" role="status" aria-label="Loading">
    <div className="h-8 w-1/3 rounded-lg bg-gray-700/60" />
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex gap-3 items-center rounded-xl border border-gray-800 p-4">
        <div className="w-12 h-12 rounded-lg bg-gray-700/60 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-2/3 rounded bg-gray-700/60" />
          <div className="h-3 w-1/3 rounded bg-gray-700/40" />
        </div>
      </div>
    ))}
    <span className="sr-only">Loading…</span>
  </div>
);
