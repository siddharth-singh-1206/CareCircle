import React from 'react';
import { HeartPulse, Check } from 'lucide-react';

// The circle: family members (each in their own colour, as in the app) around
// the person who looks after them.
const CircleArt = () => {
  const colours = ['#0284C7', '#7C3AED', '#DB2777', '#0D9488', '#4F46E5', '#0891B2'];
  const cx = 130;
  const cy = 130;
  const r = 92;
  return (
    <svg viewBox="0 0 260 260" className="w-56 h-56 xl:w-64 xl:h-64" aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#2F6B6B" strokeWidth="2" strokeDasharray="4 8" />
      {colours.map((c, i) => {
        const a = (Math.PI * 2 * i) / colours.length - Math.PI / 2;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        return (
          <g key={c}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="#1E5456" strokeWidth="2" />
            <circle cx={x} cy={y} r="22" fill={c} />
            <circle cx={x} cy={y} r="22" fill="none" stroke="#0D3A3F" strokeWidth="5" />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="38" fill="#13968C" />
      <circle cx={cx} cy={cy} r="38" fill="none" stroke="#0D3A3F" strokeWidth="6" />
      <path
        d="M130 146c-1 0-2-.4-2.8-1.1-9.6-8.6-16.2-14.4-16.2-21.4 0-5.4 4.2-9.5 9.5-9.5 3.4 0 6.6 1.6 8.5 4.2 1.9-2.6 5.1-4.2 8.5-4.2 5.3 0 9.5 4.1 9.5 9.5 0 7-6.6 12.8-16.2 21.4-.8.7-1.8 1.1-2.8 1.1z"
        fill="#fff"
      />
    </svg>
  );
};

const POINTS = [
  "Today's medicines for the whole family, morning to night",
  'Reports and prescriptions that only your family can open',
  'An emergency profile a responder can open from a QR code',
  'Share a record with a doctor for a set time, then it stops',
];

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden lg:flex flex-col justify-between bg-brand-900 text-white p-10 xl:p-14">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center">
            <HeartPulse className="w-5 h-5" />
          </span>
          <span className="text-xl font-bold tracking-tight">CareCircle</span>
        </div>

        <div className="space-y-8 max-w-md">
          <CircleArt />
          <div className="space-y-3">
            <h2 className="text-3xl xl:text-[2.5rem] xl:leading-tight font-bold tracking-tight">
              Everyone you look after, in one place.
            </h2>
            <ul className="space-y-2.5 text-base text-brand-100">
              {POINTS.map((p) => (
                <li key={p} className="flex items-start gap-2.5">
                  <Check className="w-5 h-5 text-brand-300 shrink-0 mt-0.5" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="text-sm text-brand-300">Your records stay private to your family.</p>
      </aside>

      <main className="min-h-screen flex items-center justify-center p-4 sm:p-8">{children}</main>
    </div>
  );
}
