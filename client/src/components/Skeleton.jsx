import React from 'react';

// Grey placeholder shapes shown while data loads, so the page keeps its layout
// instead of jumping when the content arrives. Screen readers hear "Loading".
const Bar = ({ className = '' }) => <div className={`rounded-lg bg-slate-200/70 ${className}`} />;

export default function Skeleton({ variant = 'list', rows = 3, label = 'Loading' }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="motion-safe:animate-pulse">
      <span className="sr-only">{label}…</span>
      {variant === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="p-4 rounded-2xl border border-line bg-white space-y-3">
              <div className="flex items-center gap-3">
                <Bar className="w-10 h-10 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Bar className="h-4 w-2/3" />
                  <Bar className="h-3 w-1/3" />
                </div>
              </div>
              <Bar className="h-3 w-full" />
              <Bar className="h-9 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-line" aria-hidden="true">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="py-3 flex items-center gap-3">
              <Bar className="w-5 h-5 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bar className={`h-4 ${i % 2 ? 'w-1/2' : 'w-2/3'}`} />
                <Bar className="h-3 w-1/3" />
              </div>
              <Bar className="h-7 w-24 rounded-lg" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
