import React from 'react';

// Allergy severity. Red is reserved for Critical; lower levels are neutral labels so
// amber keeps meaning "refill" and the page does not read as an alarm.
const STYLES = {
  Critical: 'bg-red-600 text-white',
  High: 'bg-white text-red-800 border border-red-300',
  Medium: 'bg-white text-slate-700 border border-slate-300',
  Low: 'bg-white text-slate-600 border border-slate-200',
};

export const severityStyle = (severity) => STYLES[severity] || STYLES.Low;

export default function SeverityLabel({ severity, className = '' }) {
  if (!severity) return null;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold shrink-0 ${severityStyle(severity)} ${className}`}>
      {severity}
    </span>
  );
}
