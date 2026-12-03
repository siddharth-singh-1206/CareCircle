import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, Bell, Upload, LogOut, Pill, FileText, Users, MessageSquare, PackageOpen, XCircle, Clock } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { localDate } from '../pages/Medications';

const LOW_STOCK = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const fmtWhen = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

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

export default function TopNavbar({ onMenu }) {
  const { user, family, members, logout } = useAuth();
  const isDoctor = user?.role === 'doctor';
  const navigate = useNavigate();
  const location = useLocation();

  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const seenKey = `carecircle_notifications_seen_${user?._id || user?.id || user?.email || ''}`;
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem(seenKey)) || 0);

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchData, setSearchData] = useState(null); // { medications, documents }

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);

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
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    setShowNotifications(false);
    setShowProfileMenu(false);
    setSearchOpen(false);
    setQuery('');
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

  // Search: members, medicines and documents of this family.
  const openSearch = async () => {
    setSearchOpen(true);
    if (searchData) return;
    try {
      const [med, docs] = await Promise.all([api.get('/medications'), api.get('/documents')]);
      setSearchData({ medications: med.data.medications || [], documents: docs.data.documents || [] });
    } catch (e) {
      setSearchData({ medications: [], documents: [] });
    }
  };
  useEffect(() => {
    setSearchData(null); // data may have changed on another page
  }, [location.pathname]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const nameOf = (id) => members?.find((m) => m._id === String(id?._id || id))?.fullName || '';
    const out = [];
    (members || [])
      .filter((m) => m.fullName.toLowerCase().includes(q) || (m.relation || '').toLowerCase().includes(q))
      .forEach((m) => out.push({ key: `m-${m._id}`, icon: Users, label: m.fullName, sub: m.relation, to: '/members' }));
    (searchData?.medications || [])
      .filter((m) => m.medicineName.toLowerCase().includes(q) || (m.purpose || '').toLowerCase().includes(q))
      .forEach((m) =>
        out.push({ key: `med-${m._id}`, icon: Pill, label: m.medicineName, sub: `${nameOf(m.memberId)} • ${m.dosage}`, to: '/medications' })
      );
    (searchData?.documents || [])
      .filter((d) => d.title.toLowerCase().includes(q) || (d.doctorOrLab || '').toLowerCase().includes(q))
      .forEach((d) =>
        out.push({ key: `doc-${d._id}`, icon: FileText, label: d.title, sub: `${nameOf(d.memberId)} • ${d.category}`, to: '/documents' })
      );
    return out.slice(0, 12);
  }, [query, members, searchData]);

  const initial = (user?.name || '?').replace(/^Dr\.?\s*/i, '').trim().charAt(0).toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="h-16 bg-white border-b border-line px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-4 sticky top-0 z-30">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        className="lg:hidden -ml-1 p-2 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
      >
        <Menu className="w-5 h-5" />
      </button>
      {!isDoctor ? (
        <div className="relative flex-1 max-w-xs sm:max-w-sm" ref={searchRef}>
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search members, medicines, documents…"
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-canvas border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:bg-white transition-all"
            value={query}
            onFocus={openSearch}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!searchOpen) openSearch();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
              if (e.key === 'Enter' && results[0]) navigate(results[0].to);
            }}
          />
          {searchOpen && query.trim() && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-pop border border-slate-100 py-2 z-50 max-h-80 overflow-y-auto">
              {!searchData ? (
                <p className="px-4 py-2 text-sm text-slate-500">Searching…</p>
              ) : results.length === 0 ? (
                <p className="px-4 py-2 text-sm text-slate-500">No matches.</p>
              ) : (
                results.map((r) => {
                  const Icon = r.icon;
                  return (
                    <Link key={r.key} to={r.to} className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50">
                      <Icon className="w-4 h-4 text-brand-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{r.label}</div>
                        {r.sub && <div className="text-xs text-slate-500 truncate">{r.sub}</div>}
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 text-sm font-semibold text-slate-600 truncate">
          {[user?.specialization, user?.hospital, user?.registrationNumber ? `Reg. ${user.registrationNumber}` : '']
            .filter(Boolean)
            .join(' • ')}
        </div>
      )}

      {!isDoctor && family?.familyName && (
        <div className="hidden md:flex items-center gap-2 text-sm font-semibold text-slate-700">
          <span className="w-2 h-2 rounded-full bg-brand-500"></span>
          {family.familyName}
        </div>
      )}

      <div className="flex items-center gap-3 shrink-0">
        <div className="relative" ref={notifRef}>
          <button
            onClick={toggleNotifications}
            className={`relative p-2 rounded-xl border transition-all cursor-pointer ${
              showNotifications ? 'bg-brand-50 border-brand-600 text-brand-600' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-xs font-bold absolute -top-1 -right-1 ring-2 ring-white flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2.5 w-80 bg-white rounded-2xl shadow-pop border border-slate-100 py-3 z-50">
              <div className="px-5 pb-2 border-b border-slate-100">
                <h3 className="font-semibold text-base text-slate-900">Notifications</h3>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-slate-500 text-center">You're all caught up.</p>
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
                        className={`w-full text-left px-5 py-3 flex gap-3 hover:bg-slate-50 cursor-pointer ${unread ? 'bg-brand-50' : ''}`}
                      >
                        <Icon className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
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
            to="/documents"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-900 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Upload report</span>
          </Link>
        )}

        <div className="relative" ref={profileRef}>
          <button
            onClick={() => {
              setShowProfileMenu((p) => !p);
              setShowNotifications(false);
            }}
            className="w-8 h-8 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center justify-center cursor-pointer"
            title={user?.name || ''}
          >
            {initial}
          </button>
          {showProfileMenu && (
            <div className="absolute right-0 mt-2.5 w-72 bg-white rounded-2xl shadow-pop border border-slate-100 py-3 z-50">
              <div className="px-5 pb-3 border-b border-slate-100">
                <h3 className="font-semibold text-base text-slate-900 truncate">{user?.name}</h3>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                <span className="inline-block px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 text-xs font-semibold mt-1">
                  {isDoctor ? 'Doctor' : 'Family account'}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="w-full text-left px-5 py-2.5 mt-1 text-sm font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
