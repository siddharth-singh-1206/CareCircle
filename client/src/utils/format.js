// One way of writing times across the app: 12-hour with am/pm ("8:30 pm").

// Dose times are stored as "HH:MM" (24-hour) strings.
export const fmtTime = (hhmm) => {
  if (!hhmm || typeof hhmm !== 'string') return '';
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  if (h > 23) return hhmm;
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
};

const clock = (date) => fmtTime(`${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`);

// A timestamp's time of day, e.g. "2:43 pm".
export const fmtClock = (d) => (d ? clock(new Date(d)) : '');

// Date and time, e.g. "18 Nov, 2:43 pm".
export const fmtDateTime = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${clock(date)}`;
};

// Fixed values stored in the database in Title Case ("After Meal", "Lab Report").
// The stored value never changes; only how it reads on screen.
const LABELS = {
  Anytime: 'Any time',
  'Before Meal': 'Before food',
  'After Meal': 'After food',
  'With Meal': 'With food',
  'Empty Stomach': 'Empty stomach',
  'Lab Report': 'Lab report',
  'Scan/X-Ray': 'Scan or X-ray',
  'Discharge Summary': 'Discharge summary',
  'Vaccine Certificate': 'Vaccine certificate',
};
export const labelOf = (value) => LABELS[value] || value;
