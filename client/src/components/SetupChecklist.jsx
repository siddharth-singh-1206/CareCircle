import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

// Shown to a new family until every step is done (or they hide it).
// Each step ticks itself off from the family's real data.
export default function SetupChecklist({ steps, userId, firstName }) {
  const key = `carecircle_setup_hidden_${userId || ''}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === '1');
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((s) => !s.done);

  return (
    <section className="bg-white rounded-2xl border border-line p-5 sm:p-6 space-y-4" aria-labelledby="setup-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-heading" className="text-xl font-bold text-slate-900">
            {done === 0 ? `Welcome${firstName ? `, ${firstName}` : ''}. Let's set up your circle` : 'Finish setting up'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {done} of {steps.length} done
          </p>
        </div>
        {done > 0 && (
          <button
            type="button"
            onClick={() => {
              localStorage.setItem(key, '1');
              setHidden(true);
            }}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer shrink-0"
          >
            Hide
          </button>
        )}
      </div>

      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-brand-600 meter-fill transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>

      <ol className="space-y-1">
        {steps.map((s) => {
          const isNext = s === next;
          return (
            <li key={s.label} className={`flex items-center gap-3 p-2.5 rounded-xl ${isNext ? 'bg-brand-50' : ''}`}>
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  s.done ? 'bg-emerald-600 text-white' : isNext ? 'border-2 border-brand-600' : 'border-2 border-slate-300'
                }`}
                aria-hidden="true"
              >
                {s.done && <Check className="w-4 h-4" strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className={`text-base font-semibold ${s.done ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900'}`}>
                  {s.label}
                  <span className="sr-only">{s.done ? ' (done)' : ''}</span>
                </div>
                {!s.done && <div className="text-sm text-slate-600">{s.hint}</div>}
              </div>
              {!s.done && (
                <Link
                  to={s.to}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold shrink-0 ${
                    isNext ? 'bg-brand-900 hover:bg-brand-800 text-white' : 'bg-white border border-line hover:border-brand-300 text-brand-800'
                  }`}
                >
                  {s.action}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
