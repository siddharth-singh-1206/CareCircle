import React from 'react';

// The CareCircle mark: a heart (the person who looks after everyone) inside a
// ring of six dots (the family). Same idea as the art on the sign-in page.
const HEART =
  'M130 146c-1 0-2-.4-2.8-1.1-9.6-8.6-16.2-14.4-16.2-21.4 0-5.4 4.2-9.5 9.5-9.5 3.4 0 6.6 1.6 8.5 4.2 1.9-2.6 5.1-4.2 8.5-4.2 5.3 0 9.5 4.1 9.5 9.5 0 7-6.6 12.8-16.2 21.4-.8.7-1.8 1.1-2.8 1.1z';
const DOTS = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
  return [20 + 13 * Math.cos(a), 20 + 13 * Math.sin(a)];
});

export const LogoMark = ({ className = 'w-10 h-10', tile = '#13968C' }) => (
  <svg viewBox="0 0 40 40" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect width="40" height="40" rx="11" fill={tile} className={tile === '#0D3A3F' ? 'logo-tile-light' : undefined} />
    {DOTS.map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="2.3" fill="#fff" fillOpacity="0.75" />
    ))}
    <path d={HEART} fill="#fff" transform="translate(20 20.5) scale(0.36) translate(-130 -130)" />
  </svg>
);

// Mark plus name. `onDark` for the sidebar and the sign-in panel.
export default function Logo({ onDark = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="w-9 h-9" tile={onDark ? '#13968C' : '#0D3A3F'} />
      <span className={`text-lg font-bold tracking-tight leading-none ${onDark ? 'text-white' : 'text-brand-900'}`}>CareCircle</span>
    </span>
  );
}
