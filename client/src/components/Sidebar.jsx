import React, { useEffect, useState } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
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

export default function Sidebar() {
  const { user, members, logout } = useAuth();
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
      name: 'Family Members',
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
      name: 'Doctor Sharing',
      to: '/doctor-sharing',
      icon: Share2,
      badge: shareCount > 0 ? String(shareCount) : '',
    },
    {
      name: 'Find Doctors',
      to: '/doctors',
      icon: Stethoscope,
    },
  ];

  const doctorNavItems = [
    {
      name: 'Patient Requests',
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
    <aside className="w-60 bg-[#013A40] text-white h-screen sticky top-0 flex flex-col justify-between select-none z-30 shrink-0">
      
      {/* Top Section: Brand & Nav */}
      <div className="flex flex-col">
        
        {/* Brand Header matching screenshot */}
        <div className="h-18 flex items-center gap-3 px-5 border-b border-[#024D55]/50">
          <div className="w-9 h-9 rounded-xl bg-[#00A896] text-white flex items-center justify-center font-bold shadow-xs">
            <HeartPulse className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-extrabold text-lg tracking-tight text-white block leading-tight">
              CareCircle
            </span>
            <span className="block text-[9px] tracking-widest uppercase font-bold text-[#78B9B5] mt-0.5">
              {isDoctor ? 'DOCTOR CLINICAL' : 'FAMILY HEALTH'}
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
                  `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#008985] text-white shadow-xs font-bold'
                      : 'text-[#94BDBB] hover:text-white hover:bg-[#024D55]/60'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span className="bg-[#00B4A6] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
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
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#DE3B3B] hover:bg-[#C93030] text-white text-xs font-bold transition-all shadow-xs"
          >
            <div className="flex items-center gap-2">
              <Siren className="w-4 h-4 text-white" />
              <span className="font-bold text-white tracking-wide">Emergency</span>
            </div>
            <span className="bg-white/95 text-[#DE3B3B] text-[9px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs">
              {emergencyReady ? 'READY' : 'SET UP'}
            </span>
          </Link>
        ) : null}

        {/* User Profile Strip */}
        <div className="flex items-center justify-between pt-1 px-1">
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 rounded-full bg-[#00A896] text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
              {initials || '?'}
            </div>
            <div className="truncate">
              <div className="text-xs font-bold text-white truncate leading-tight">
                {userName}
              </div>
              <div className="text-[10px] text-[#86BCB9] truncate font-medium">
                {subtitle}
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              if (user) {
                if (window.confirm('Do you want to log out of CareCircle?')) {
                  logout();
                  navigate('/login');
                }
              } else {
                navigate('/login');
              }
            }}
            title={user ? 'Sign Out' : 'Sign In'}
            className="p-1.5 rounded-lg text-[#86BCB9] hover:text-white hover:bg-[#024D55] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

      </div>

    </aside>
  );
}
