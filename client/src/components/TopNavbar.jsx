import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  LogOut,
  Pill,
  FileText,
  Users,
  MessageSquare,
  PackageOpen,
  XCircle,
  Clock,
  Siren,
  Share2,
  Stethoscope,
  CornerDownLeft,
  Sun,
  Moon,
  Settings as SettingsIcon,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { localDate } from '../pages/Medications';
import { fmtDateTime as fmtWhen, labelOf } from '../utils/format';
import { initialsOf } from './MemberAvatar';
import Logo from './Logo';
import { useDialog } from './Dialog';
import useDueDoses from '../hooks/useDueDoses';
import useShareCount from '../hooks/useShareCount';
import useTheme from '../hooks/useTheme';

const LOW_STOCK = 5;
const DAY_MS = 24 * 60 * 60 * 1000;


const ICONS = { dose: Pill, stock: PackageOpen, note: MessageSquare, declined: XCircle, request: Clock };

// Build the notification list from live data. Nothing here is stored or invented.
const buildFamilyNotifications = ({ schedule, medications, grants }) => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const items = [];
  const due = schedule.filter((d) => d.status === 'pending');
  if (due.length) {
    items.push({
      id: `dose-${localDate()}`,
      type: 'dose',
      title: `${due.length} ${due.length === 1 ? 'dose' : 'doses'} still due today`,
      body: due
        .slice(0, 3)
        .map((d) => `${d.medicineName} (${d.member?.fullName || ''}, ${d.slot})`)
        .join(', '),
      at: todayStart,
      to: '/medications',
    });
  }
  medications
    .filter((m) => typeof m.stockLeft === 'number' && m.stockLeft <= LOW_STOCK)
    .forEach((m) =>
      items.push({
        id: `stock-${m._id}-${m.stockLeft}`,
        type: 'stock',
        title: `${m.medicineName}: ${m.stockLeft} left`,
        body: 'Refill soon',
        at: todayStart,
        to: '/medications',
      })
    );
  const since = Date.now() - 14 * DAY_MS;
  grants.forEach((g) => {
    (g.doctorNotes || [])
      .filter((n) => new Date(n.createdAt).getTime() > since)
      .forEach((n) =>
        items.push({
          id: `note-${n._id}`,
          type: 'note',
          title: `${n.doctorName} wrote about ${g.memberId?.fullName || 'your family member'}`,
          body: n.comment,
          at: new Date(n.createdAt),
          to: '/doctor-sharing',
        })
      );
    if (g.status === 'rejected' && new Date(g.respondedAt || g.createdAt).getTime() > since) {
      items.push({
        id: `declined-${g._id}`,
        type: 'declined',
        title: `${g.doctorName} declined the request for ${g.memberId?.fullName || 'your family member'}`,
        body: [g.rejectionReason, g.referralDoctor ? `Suggested: ${g.referralDoctor}` : ''].filter(Boolean).join(' '),
        at: new Date(g.respondedAt || g.createdAt),
        to: '/doctor-sharing',
      });
    }
  });
  return items.sort((a, b) => b.at - a.at);
};

const buildDoctorNotifications = ({ requests }) =>
  requests
    .filter((r) => r.status === 'pending' && new Date(r.expiresAt) > new Date())
    .map((r) => ({
      id: `request-${r._id}`,
      type: 'request',
      title: `New request: ${r.memberId?.fullName || 'patient'}`,
      body: r.chiefComplaint || `Shared by ${r.grantedBy?.name || 'a family'}`,
      at: new Date(r.createdAt),
      to: '/doctor',
    }))
    .sort((a, b) => b.at - a.at);

export default function TopNavbar() {
  const { user, family, members, logout } = useAuth();
  const isDoctor = user?.role === 'doctor';
  const navigate = useNavigate();
  const location = useLocation();
  const dialog = useDialog();
  const dueDoses = useDueDoses(Boolean(user) && !isDoctor);
  const shareCount = useShareCount(user);
  const [theme, setTheme] = useTheme();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const seenKey = `carecircle_notifications_seen_${user?._id || user?.id || user?.email || ''}`;
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem(seenKey)) || 0);

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchData, setSearchData] = useState(null); // { medications, documents }
  const [activeResult, setActiveResult] = useState(0);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const searchInputRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      if (isDoctor) {
        const res = await api.get('/shares/doctor/all-requests');
        setNotifications(buildDoctorNotifications({ requests: res.data.requests || [] }));
      } else {
        const [sch, med, sh] = await Promise.all([
          api.get('/medications/schedule/today', { params: { date: localDate() } }),
          api.get('/medications', { params: { activeOnly: 'true' } }),
          api.get('/shares'),
        ]);
        setNotifications(
          buildFamilyNotifications({
            schedule: sch.data.schedule || [],
            medications: med.data.medications || [],
            grants: sh.data.grants || [],
          })
        );
      }
    } catch (e) {
      // Keep the previous list; the pages themselves show load errors.
    }
  }, [user, isDoctor]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, location.pathname]);

  useEffect(() => {
    const refresh = () => loadNotifications();
    window.addEventListener('carecircle:doses-changed', refresh);
    window.addEventListener('carecircle:shares-changed', refresh);
    return () => {
      window.removeEventListener('carecircle:doses-changed', refresh);
      window.removeEventListener('carecircle:shares-changed', refresh);
    };
  }, [loadNotifications]);

  useEffect(() => {
    setSeenAt(Number(localStorage.getItem(seenKey)) || 0);
  }, [seenKey]);

  // Close popovers on outside click.
  useEffect(() => {
    const onDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifications(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setShowProfileMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    setShowNotifications(false);
    setShowProfileMenu(false);
    setSearchOpen(false);
    setQuery('');
    setSearchData(null); // data may have changed on another page
  }, [location.pathname]);

  const unreadCount = notifications.filter((n) => n.at.getTime() > seenAt).length;

  const toggleNotifications = () => {
    const opening = !showNotifications;
    setShowNotifications(opening);
    setShowProfileMenu(false);
    if (!opening) {
      // Closing marks everything that was shown as seen.
      const now = Date.now();
      localStorage.setItem(seenKey, String(now));
      setSeenAt(now);
    }
  };

  // Search: members, medicines and documents of this family, in a window
  // opened from the bar or with Ctrl+K / Cmd+K.
  const openSearch = useCallback(async () => {
    setSearchOpen(true);
    setShowNotifications(false);
    setShowProfileMenu(false);
    if (searchData) return;
    try {
      const [med, docs] = await Promise.all([api.get('/medications'), api.get('/documents')]);
      setSearchData({ medications: med.data.medications || [], documents: docs.data.documents || [] });
    } catch (e) {
      setSearchData({ medications: [], documents: [] });
    }
  }, [searchData]);

  useEffect(() => {
    if (isDoctor) return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isDoctor, openSearch]);

  useEffect(() => {
    if (!searchOpen) return undefined;
    searchInputRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [searchOpen]);

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const nameOf = (id) => members?.find((m) => m._id === String(id?._id || id))?.fullName || '';
    const out = [];
    (members || [])
      .filter((m) => m.fullName.toLowerCase().includes(q) || (m.relation || '').toLowerCase().includes(q))
      .forEach((m) => out.push({ key: `m-${m._id}`, icon: Users, label: m.fullName, sub: m.relation, to: '/members', group: 'Family members' }));
    (searchData?.medications || [])
      .filter((m) => m.medicineName.toLowerCase().includes(q) || (m.purpose || '').toLowerCase().includes(q))
      .forEach((m) =>
        out.push({ key: `med-${m._id}`, icon: Pill, label: m.medicineName, sub: `${nameOf(m.memberId)} • ${m.dosage}`, to: '/medications', group: 'Medicines' })
      );
    (searchData?.documents || [])
      .filter((d) => d.title.toLowerCase().includes(q) || (d.doctorOrLab || '').toLowerCase().includes(q))
      .forEach((d) =>
        out.push({ key: `doc-${d._id}`, icon: FileText, label: d.title, sub: `${nameOf(d.memberId)} • ${labelOf(d.category)}`, to: '/documents', group: 'Documents' })
      );
    return out.slice(0, 12);
  }, [query, members, searchData]);

  useEffect(() => setActiveResult(0), [query]);

  const navItems = isDoctor
    ? [{ name: 'Patient requests', to: '/doctor', count: shareCount }]
    : [
        { name: 'Today', to: '/', end: true },
        { name: 'Members', to: '/members' },
        { name: 'Medicines', to: '/medications', count: dueDoses },
        { name: 'Documents', to: '/documents' },
        { name: 'Sharing', to: '/doctor-sharing', count: shareCount },
        { name: 'Doctors', to: '/doctors' },
      ];

  const signOut = async () => {
    setShowProfileMenu(false);
    if (await dialog.confirm({ title: 'Sign out of CareCircle?', confirmLabel: 'Sign out' })) {
      logout();
      navigate('/login');
    }
  };

  const iconBtn = 'relative w-10 h-10 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer';

  return (
    <>
      <div className="sticky top-0 z-30 px-2 sm:px-4 pt-2 sm:pt-3 print:hidden">
      <header className="max-w-7xl mx-auto bg-white/90 backdrop-blur-md rounded-2xl border border-white shadow-[0_1px_2px_rgba(13,58,63,0.04),0_10px_30px_-14px_rgba(13,58,63,0.18)]">
        <div className="h-16 px-3 sm:px-5 flex items-center gap-2 xl:gap-3">
          <Link to={isDoctor ? '/doctor' : '/'} className="shrink-0 rounded-xl" aria-label="CareCircle home">
            <Logo />
          </Link>

          <nav aria-label="Main" className="hidden lg:flex items-center gap-0.5 xl:gap-1 ml-2 xl:ml-6 min-w-0">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 h-10 px-3 xl:px-4 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive ? 'bg-brand-900 text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.name}
                    {item.count > 0 && (
                      <span
                        className={`min-w-5 h-5 px-1.5 rounded-full text-xs font-bold flex items-center justify-center tabular-nums ${
                          isActive ? 'bg-white/20 text-white' : 'bg-brand-100 text-brand-800'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex-1" />

          {!isDoctor && (
            <>
              <button
                type="button"
                onClick={openSearch}
                className="hidden xl:inline-flex items-center gap-2 h-10 pl-3.5 pr-2 w-52 rounded-xl bg-slate-50 border border-line text-sm text-slate-500 hover:border-brand-300 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span className="flex-1 text-left">Search</span>
                <kbd className="px-1.5 py-0.5 rounded-md bg-white border border-line text-xs font-semibold text-slate-500">Ctrl K</kbd>
              </button>
              <button type="button" onClick={openSearch} className={`${iconBtn} xl:hidden`} aria-label="Search">
                <Search className="w-5 h-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setTheme(nextTheme)}
            className={iconBtn}
            aria-label={`Switch to ${nextTheme} mode`}
            title={`Switch to ${nextTheme} mode`}
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <div className="relative" ref={notifRef}>
            <button
              onClick={toggleNotifications}
              className={`${iconBtn} ${showNotifications ? 'bg-slate-100' : ''}`}
              title="Notifications"
              aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} new` : 'Notifications'}
              aria-expanded={showNotifications}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="min-w-5 h-5 px-1 rounded-full bg-brand-700 text-white text-xs font-bold absolute top-0 right-0 ring-2 ring-white flex items-center justify-center tabular-nums" aria-hidden="true">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] bg-white rounded-2xl shadow-pop border border-line overflow-hidden z-50 animate-settle origin-top-right">
                <div className="px-5 py-3.5 border-b border-line">
                  <h3 className="font-semibold text-base text-slate-900">Notifications</h3>
                </div>
                <div className="max-h-96 overflow-y-auto p-1.5">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-slate-500 text-center">You're all caught up.</p>
                  ) : (
                    notifications.map((n) => {
                      const Icon = ICONS[n.type] || Bell;
                      const unread = n.at.getTime() > seenAt;
                      return (
                        <button
                          key={n.id}
                          onClick={() => {
                            toggleNotifications();
                            navigate(n.to);
                          }}
                          className={`w-full text-left px-3.5 py-3 rounded-xl flex gap-3 hover:bg-slate-50 cursor-pointer ${unread ? 'bg-brand-50/70' : ''}`}
                        >
                          <span className="w-8 h-8 rounded-full bg-canvas flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-brand-700" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                            {n.body && <div className="text-xs text-slate-600 line-clamp-2">{n.body}</div>}
                            {(n.type === 'note' || n.type === 'declined' || n.type === 'request') && (
                              <div className="text-xs text-slate-500 mt-0.5">{fmtWhen(n.at)}</div>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {!isDoctor && (
            <Link
              to="/emergency"
              aria-label="Emergency"
              title="Emergency"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-[0_6px_16px_-6px_rgba(220,38,38,0.6)]"
            >
              <Siren className="w-5 h-5" />
            </Link>
          )}

          <div className="relative" ref={profileRef}>
            <button
              onClick={() => {
                setShowProfileMenu((p) => !p);
                setShowNotifications(false);
              }}
              className="w-10 h-10 rounded-full bg-brand-900 hover:bg-brand-800 text-white text-sm font-semibold flex items-center justify-center cursor-pointer"
              aria-label="Account menu"
              aria-expanded={showProfileMenu}
              title={user?.name || ''}
            >
              {initialsOf(user?.name || '')}
            </button>
            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-pop border border-line overflow-hidden z-50 animate-settle origin-top-right">
                <div className="px-5 py-4 border-b border-line">
                  <div className="font-semibold text-base text-slate-900 truncate">{user?.name}</div>
                  <div className="text-sm text-slate-500 truncate">{user?.email}</div>
                  <div className="text-sm text-slate-600 mt-1 truncate">
                    {isDoctor ? 'Doctor account' : family?.familyName || 'Family account'}
                  </div>
                </div>
                <div className="p-1.5">
                  {!isDoctor && (
                    <div className="lg:hidden">
                      <Link to="/doctor-sharing" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50">
                        <Share2 className="w-4 h-4 text-slate-500" /> Doctor sharing
                        {shareCount > 0 && <span className="ml-auto text-xs font-bold text-brand-800 bg-brand-50 rounded-full px-2 py-0.5">{shareCount}</span>}
                      </Link>
                      <Link to="/doctors" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50">
                        <Stethoscope className="w-4 h-4 text-slate-500" /> Find doctors
                      </Link>
                      <div className="my-1.5 border-t border-line" />
                    </div>
                  )}
                  <Link to="/settings" className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50">
                    <SettingsIcon className="w-4 h-4 text-slate-500" /> Settings
                  </Link>
                  <button
                    onClick={signOut}
                    className="w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-slate-500" /> Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      </div>

      {searchOpen && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center px-4 pt-[10vh]"
          onMouseDown={closeSearch}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="w-full max-w-xl bg-white rounded-2xl shadow-pop border border-line overflow-hidden animate-settle"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 border-b border-line">
              <Search className="w-5 h-5 text-slate-500 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search members, medicines, documents"
                aria-label="Search members, medicines, documents"
                className="flex-1 h-14 bg-transparent text-base text-slate-900 placeholder-slate-500 focus:outline-none"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') closeSearch();
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveResult((i) => Math.min(i + 1, results.length - 1));
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveResult((i) => Math.max(i - 1, 0));
                  }
                  if (e.key === 'Enter' && results[activeResult]) navigate(results[activeResult].to);
                }}
              />
              <button type="button" onClick={closeSearch} className="text-sm font-semibold text-slate-500 hover:text-slate-900 cursor-pointer">
                Close
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {!query.trim() ? (
                <p className="px-3 py-6 text-sm text-slate-500 text-center">Type a name, a medicine or a report.</p>
              ) : !searchData ? (
                <p className="px-3 py-6 text-sm text-slate-500 text-center">Searching…</p>
              ) : results.length === 0 ? (
                <p className="px-3 py-6 text-sm text-slate-500 text-center">Nothing matches “{query.trim()}”.</p>
              ) : (
                results.map((r, i) => {
                  const Icon = r.icon;
                  const showGroup = i === 0 || results[i - 1].group !== r.group;
                  return (
                    <React.Fragment key={r.key}>
                      {showGroup && <div className="px-3 pt-3 pb-1 text-xs font-semibold text-slate-500">{r.group}</div>}
                      <Link
                        to={r.to}
                        onMouseEnter={() => setActiveResult(i)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${i === activeResult ? 'bg-brand-50' : ''}`}
                      >
                        <span className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-brand-700" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">{r.label}</div>
                          {r.sub && <div className="text-xs text-slate-500 truncate">{r.sub}</div>}
                        </div>
                        {i === activeResult && <CornerDownLeft className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />}
                      </Link>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
