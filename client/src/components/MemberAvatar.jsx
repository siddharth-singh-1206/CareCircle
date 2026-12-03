import React from 'react';

// Every family member gets their own colour, used wherever that person appears,
// so you can tell whose medicine or report it is before reading the name.
// Red, amber and green are left out on purpose: they mean danger, refill and done.
// Full class strings are written out so Tailwind keeps them.
const PALETTE = [
  { soft: 'bg-sky-100 text-sky-900', solid: 'bg-sky-700 text-white', dot: 'bg-sky-600', ring: 'ring-sky-200', bar: 'border-t-sky-600' },
  { soft: 'bg-violet-100 text-violet-900', solid: 'bg-violet-700 text-white', dot: 'bg-violet-600', ring: 'ring-violet-200', bar: 'border-t-violet-600' },
  { soft: 'bg-pink-100 text-pink-900', solid: 'bg-pink-700 text-white', dot: 'bg-pink-600', ring: 'ring-pink-200', bar: 'border-t-pink-600' },
  { soft: 'bg-teal-100 text-teal-900', solid: 'bg-teal-700 text-white', dot: 'bg-teal-600', ring: 'ring-teal-200', bar: 'border-t-teal-600' },
  { soft: 'bg-indigo-100 text-indigo-900', solid: 'bg-indigo-700 text-white', dot: 'bg-indigo-600', ring: 'ring-indigo-200', bar: 'border-t-indigo-600' },
  { soft: 'bg-cyan-100 text-cyan-900', solid: 'bg-cyan-700 text-white', dot: 'bg-cyan-600', ring: 'ring-cyan-200', bar: 'border-t-cyan-600' },
  { soft: 'bg-fuchsia-100 text-fuchsia-900', solid: 'bg-fuchsia-700 text-white', dot: 'bg-fuchsia-600', ring: 'ring-fuchsia-200', bar: 'border-t-fuchsia-600' },
  { soft: 'bg-blue-100 text-blue-900', solid: 'bg-blue-700 text-white', dot: 'bg-blue-600', ring: 'ring-blue-200', bar: 'border-t-blue-600' },
];

const idOf = (m) => String((m && (m._id || m.id)) || m || '');

// Colours follow the family's own order (oldest member first), so up to eight
// people never share a colour. AuthContext reports the order when members load.
let order = [];
export const setMemberOrder = (members = []) => {
  order = members.map((m) => idOf(m));
};

// Stable for a member across pages and reloads.
export const memberTone = (member) => {
  const id = idOf(member);
  const i = order.indexOf(id);
  if (i !== -1) return PALETTE[i % PALETTE.length];
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

export const initialsOf = (name = '') =>
  name
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

// Rounded squares: soft, and easy to tell apart from round buttons.
const SIZES = {
  xs: 'w-7 h-7 text-xs rounded-lg',
  sm: 'w-8 h-8 text-xs rounded-lg',
  md: 'w-10 h-10 text-sm rounded-xl',
  lg: 'w-12 h-12 text-base rounded-xl',
  xl: 'w-16 h-16 text-xl rounded-2xl',
};

export default function MemberAvatar({ member, name, size = 'md', solid = false, className = '', title }) {
  const tone = memberTone(member);
  const label = name || member?.fullName || '';
  return (
    <span
      className={`inline-flex items-center justify-center font-semibold shrink-0 select-none ${SIZES[size]} ${
        solid ? tone.solid : tone.soft
      } ${className}`}
      title={title}
      aria-hidden="true"
    >
      {initialsOf(label)}
    </span>
  );
}
