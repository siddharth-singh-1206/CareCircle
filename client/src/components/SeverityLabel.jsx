import React from 'react';

// Allergy severity as soft pills: red for Critical, orange for High, grey below.
// Amber stays free to mean "refill".
const STYLES = {
  Critical: 'bg-red-100 text-red-800',
  High: 'bg-orange-100 text-orange-800',
  Medium: 'bg-slate-100 text-slate-700',
  Low: 'bg-slate-100 text-slate-600',
};

export const severityStyle = (severity) => STYLES[severity] || STYLES.Low;

export default function SeverityLabel({ severity, className = '' }) {
  if (!severity) return null;
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${severityStyle(severity)} ${className}`}>
      {severity}
    </span>
  );
}
