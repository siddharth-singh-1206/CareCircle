import React, { useEffect, useState } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from './Dialog';
import {
  LayoutDashboard,
  Users,
  Pill,
  Folder,
  Share2,
  LogOut,
  Siren,
  HeartPulse,
  Stethoscope
} from 'lucide-react';

export default function Sidebar({ open = false, onClose }) {
  const dialog = useDialog();
  const { user, family, members, logout } = useAuth();
  const navigate = useNavigate();
  const isDoctor = user?.role === 'doctor';

  // Doctor: requests waiting for an answer. Family: shares that are active or awaiting a doctor.
  const [shareCount, setShareCount] = useState(0);
  // Pending doses today, from the server; refreshed on each navigation.
  const location = useLocation();
  const [dueDosesCount, setDueDosesCount] = useState(0);
  useEffect(() => {
    if (!user || isDoctor) return;
    let cancelled = false;
    const refresh = () =>
      api
        .get('/medications/schedule/today', { params: { date: new Date().toLocaleDateString('en-CA') } })
        .then((res) => {
          if (!cancelled) setDueDosesCount((res.data.schedule || []).filter((d) => d.status === 'pending').length);
        })
        .catch(() => {
          if (!cancelled) setDueDosesCount(0);
        });
    refresh();
    // Pages that change doses announce it so the badge stays current.
    window.addEventListener('carecircle:doses-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('carecircle:doses-changed', refresh);
    };
  }, [user, isDoctor, location.pathname]);

  // The mobile drawer closes after navigating, and on Escape.
  useEffect(() => {
    onClose?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const refresh = () =>
      (isDoctor ? api.get('/shares/doctor/all-requests') : api.get('/shares'))
        .then((res) => {
          if (cancelled) return;
          const now = new Date();
          const list = isDoctor ? res.data.requests || [] : res.data.grants || [];
          const wanted = isDoctor ? ['pending'] : ['pending', 'active'];
          setShareCount(list.filter((g) => wanted.includes(g.status) && new Date(g.expiresAt) > now).length);
        })
        .catch(() => {
          if (!cancelled) setShareCount(0);
        });
    refresh();
    window.addEventListener('carecircle:shares-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('carecircle:shares-changed', refresh);
    };
  }, [user, isDoctor, location.pathname, location.search]);

  const familyNavItems = [
    { name: 'Dashboard', to: '/', icon: LayoutDashboard },
    {
      name: 'Family members',
      to: '/members',
      icon: Users,
      badge: members && members.length > 0 ? String(members.length) : '',
    },
    {
      name: 'Medicines',
      to: '/medications',
      icon: Pill,
      badge: dueDosesCount > 0 ? `${dueDosesCount} due` : '',
    },
    { name: 'Documents', to: '/documents', icon: Folder },
    {
      name: 'Doctor sharing',
      to: '/doctor-sharing',
      icon: Share2,
      badge: shareCount > 0 ? String(shareCount) : '',
    },
    {
      name: 'Find doctors',
      to: '/doctors',
      icon: Stethoscope,
    },
  ];

  const doctorNavItems = [
    {
      name: 'Patient requests',
      to: '/doctor',
      icon: HeartPulse,
      badge: shareCount > 0 ? `${shareCount} new` : '',
    },
  ];

  const navItems = isDoctor ? doctorNavItems : familyNavItems;

  const primaryMember = members && members.length > 0 ? members[0] : null;
  const emergencyReady = Boolean(primaryMember?.emergencyCode && primaryMember?.isEmergencyEnabled !== false);
  const userName = user?.name || '';
  const initials = userName
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  const subtitle = isDoctor
    ? [user?.specialization, user?.hospital].filter(Boolean).join(' • ')
    : 'Family account';

  return (
    <>
    {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={onClose} aria-hidden="true" />}
    <aside
      className={`w-64 lg:w-60 bg-brand-900 text-white h-screen fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 lg:z-30 flex flex-col justify-between select-none shrink-0 overflow-y-auto transition-transform duration-200 lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="flex flex-col">

        <div className="h-18 flex items-center gap-3 px-5 border-b border-brand-800/50">
          <div className="w-9 h-9 rounded-xl bg-brand-500 text-white flex items-center justify-center font-semibold shrink-0">
            <HeartPulse className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-xl tracking-tight text-white block leading-tight">
              CareCircle
            </span>
            <span className="block text-sm text-brand-200 mt-0.5 leading-snug line-clamp-2" title={family?.familyName || undefined}>
              {isDoctor ? 'For doctors' : family?.familyName || 'Family health'}
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="p-3.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-brand-600 text-white font-semibold'
                      : 'text-brand-200 hover:text-white hover:bg-brand-800/60'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span className="bg-brand-100 text-brand-900 text-xs font-semibold px-2 py-0.5 rounded-full">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Section: Emergency SOS & User Profile matching screenshot */}
      <div className="p-3.5 space-y-3">
        
        {/* If Family: Emergency SOS Button. If Doctor: Clinical On-Duty Badge */}
        {!isDoctor ? (
          <Link
            to={emergencyReady ? `/emergency/${primaryMember.emergencyCode}` : '/members'}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-all"
          >
            <div className="flex items-center gap-2">
              <Siren className="w-4 h-4 text-white" />
              <span className="font-semibold text-white">Emergency</span>
            </div>
            <span className="bg-white/95 text-red-600 text-xs font-bold px-2 py-0.5 rounded-lg">
              {emergencyReady ? 'Ready' : 'Set up'}
            </span>
          </Link>
        ) : null}

        {/* User Profile Strip */}
        <div className="flex items-center justify-between pt-1 px-1">
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 rounded-full bg-brand-600 text-white font-semibold flex items-center justify-center text-sm shrink-0">
              {initials || '?'}
            </div>
            <div className="truncate">
              <div className="text-sm font-semibold text-white truncate leading-tight">
                {userName}
              </div>
              <div className="text-xs text-brand-200 truncate font-medium">
                {subtitle}
              </div>
            </div>
          </div>

          <button
            onClick={async () => {
              if (user) {
                if (await dialog.confirm({ title: 'Sign out of CareCircle?', confirmLabel: 'Sign out' })) {
                  logout();
                  navigate('/login');
                }
              } else {
                navigate('/login');
              }
            }}
            title={user ? 'Sign out' : 'Sign in'}
            className="p-1.5 rounded-lg text-brand-200 hover:text-white hover:bg-brand-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

      </div>

    </aside>
    </>
  );
}
