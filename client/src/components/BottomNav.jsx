import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, Pill, Folder, Siren } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useDueDoses from '../hooks/useDueDoses';

// Phones only: the five places a family uses most, one tap away.
export default function BottomNav() {
  const { user } = useAuth();
  const isFamily = user && user.role !== 'doctor';
  const due = useDueDoses(isFamily);
  if (!isFamily) return null;

  const items = [
    { name: 'Today', to: '/', icon: LayoutDashboard, end: true },
    { name: 'Members', to: '/members', icon: Users },
    { name: 'Medicines', to: '/medications', icon: Pill, count: due },
    { name: 'Documents', to: '/documents', icon: Folder },
    { name: 'Emergency', to: '/emergency', icon: Siren, danger: true },
  ];

  return (
    <nav
      aria-label="Main"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-line grid grid-cols-5 pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      {items.map(({ name, to, icon: Icon, end, count, danger }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-1 h-16 text-xs font-semibold ${
              danger ? 'text-red-700' : isActive ? 'text-brand-800' : 'text-slate-500'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && !danger && <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-brand-600 meter-fill" aria-hidden="true" />}
              <span className="relative">
                <Icon className="w-6 h-6" strokeWidth={isActive ? 2.25 : 1.75} />
                {count > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-5 h-5 px-1 rounded-full bg-brand-700 text-white text-xs font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                    {count}
                    <span className="sr-only"> doses due</span>
                  </span>
                )}
              </span>
              {name}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
