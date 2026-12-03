import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Pill,
  Users,
  Share2,
  CheckCircle2,
  Circle,
  XCircle,
  MessageSquare,
  PackageOpen,
  Plus,
  ChevronRight,
  Siren,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import MemberHealthModal from '../components/MemberHealthModal';
import { getAgeYears, getInitials } from './FamilyMembers';
import { localDate } from './Medications';
import SeverityLabel from '../components/SeverityLabel';
import Skeleton from '../components/Skeleton';
import { fmtDateTime, fmtTime, labelOf } from '../utils/format';
import usePageTitle from '../hooks/usePageTitle';

const LOW_STOCK = 5;
const SEVERITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };


const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

// Tiles stay quiet at rest and only take a colour when the number needs you:
// amber = something to restock or answer, green = today's doses all done.
const TILE_TONES = {
  calm: { tile: 'bg-white border-line hover:border-brand-300', icon: 'bg-brand-50 text-brand-700', hint: 'text-slate-600' },
  amber: { tile: 'bg-amber-50 border-amber-300 hover:border-amber-400', icon: 'bg-amber-100 text-amber-800', hint: 'text-amber-900 font-semibold' },
  done: { tile: 'bg-white border-line hover:border-brand-300', icon: 'bg-emerald-50 text-emerald-700', hint: 'text-emerald-800 font-semibold' },
};

const Stat = ({ icon: Icon, label, value, hint, to, tone = 'calm', progress = null }) => {
  const t = TILE_TONES[tone] || TILE_TONES.calm;
  return (
    <Link to={to} className={`rounded-2xl p-5 border transition-colors flex flex-col gap-3 ${t.tile}`}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${t.icon}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <span className="text-sm text-slate-600 block">{label}</span>
          <div className="text-2xl font-bold text-slate-900 leading-tight tabular-nums">{value}</div>
          {hint && <span className={`text-sm ${t.hint}`}>{hint}</span>}
        </div>
      </div>
      {progress !== null && (
        <div
          className="h-2 rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${progress === 100 ? 'bg-emerald-600' : 'bg-brand-600'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </Link>
  );
};

export default function Dashboard() {
  usePageTitle('Dashboard');
  const { user, members, refreshMembers } = useAuth();
  const [schedule, setSchedule] = useState([]);
  const [records, setRecords] = useState([]);
  const [medications, setMedications] = useState([]);
  const [grants, setGrants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyDose, setBusyDose] = useState('');
  const [doseError, setDoseError] = useState('');
  const [openMember, setOpenMember] = useState(null);

  const load = useCallback(async () => {
    try {
      const [sch, rec, med, sh] = await Promise.all([
        api.get('/medications/schedule/today', { params: { date: localDate() } }),
        api.get('/records'),
        api.get('/medications', { params: { activeOnly: 'true' } }),
        api.get('/shares'),
      ]);
      setSchedule(sch.data.schedule || []);
      setRecords(rec.data.records || []);
      setMedications(med.data.medications || []);
      setGrants(sh.data.grants || []);
      setLoadError('');
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Some information could not be loaded. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, members]);

  const markDose = async (dose, status) => {
    const key = `${dose.medicationId}-${dose.slot}`;
    setBusyDose(key);
    setDoseError('');
    try {
      await api.post(`/medications/${dose.medicationId}/log`, { date: localDate(), timeSlot: dose.slot, status });
      // Reload everything a dose touches: the schedule and stock (refill alerts).
      await load();
      window.dispatchEvent(new Event('carecircle:doses-changed'));
    } catch (err) {
      setDoseError(err.response?.data?.message || 'Could not update the dose. Try again.');
    } finally {
      setBusyDose('');
    }
  };

  const hasMembers = members && members.length > 0;
  const taken = schedule.filter((d) => d.status === 'taken').length;
  const pending = schedule.filter((d) => d.status === 'pending');
  const now = new Date();
  const activeGrants = grants.filter((g) => ['active', 'pending'].includes(g.status) && new Date(g.expiresAt) > now);

  const criticalAllergies = useMemo(
    () =>
      records
        .filter((r) => r.type === 'allergy' && ['Critical', 'High'].includes(r.severity))
        .sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9)),
    [records]
  );
  const lowStock = useMemo(
    () => medications.filter((m) => typeof m.stockLeft === 'number' && m.stockLeft <= LOW_STOCK),
    [medications]
  );
  const recentNotes = useMemo(
    () =>
      grants
        .flatMap((g) => (g.doctorNotes || []).map((n) => ({ ...n, member: g.memberId, grantId: g._id })))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 4),
    [grants]
  );
  const declined = grants.filter((g) => g.status === 'rejected').slice(0, 2);
  const awaitingDoctor = activeGrants.filter((g) => g.status === 'pending');
  const dosePct = schedule.length ? Math.round((taken / schedule.length) * 100) : null;

  const perMember = useMemo(() => {
    const map = {};
    const ensure = (id) => (map[String(id?._id || id)] ||= { total: 0, taken: 0, allergies: 0, conditions: 0 });
    schedule.forEach((d) => {
      const s = ensure(d.member);
      s.total += 1;
      if (d.status === 'taken') s.taken += 1;
    });
    records.forEach((r) => {
      const s = ensure(r.memberId);
      if (r.type === 'allergy') s.allergies += 1;
      if (r.type === 'chronic_condition') s.conditions += 1;
    });
    return map;
  }, [schedule, records]);

  const memberName = (m) => (typeof m === 'object' ? m?.fullName : members?.find((x) => x._id === m)?.fullName) || '';
  const firstName = (user?.name || '').split(' ')[0];

  if (!loading && !hasMembers) {
    return (
      <div className="p-6 sm:p-8 max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl p-8 text-center space-y-4 border border-line">
          <Users className="w-10 h-10 text-brand-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">Welcome{firstName ? `, ${firstName}` : ''}</h1>
          <p className="text-base text-slate-600 max-w-md mx-auto">
            Start by adding the people you care for. Then you can track their medicines, keep their reports in one place,
            share records with doctors and set up an emergency profile.
          </p>
          <Link
            to="/members"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-900 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Add a family member
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <span className="text-base text-slate-600">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </h1>
      </div>

      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat
          icon={schedule.length && !pending.length ? CheckCircle2 : Pill}
          label="Today's doses"
          value={schedule.length ? `${taken} of ${schedule.length}` : '—'}
          hint={schedule.length ? (pending.length ? `${pending.length} still due` : 'All taken') : 'No doses scheduled'}
          to="/medications"
          tone={schedule.length && !pending.length ? 'done' : 'calm'}
          progress={dosePct}
        />
        <Stat icon={Users} label="Family members" value={members?.length || 0} to="/members" />
        <Stat
          icon={Share2}
          label="Shared with doctors"
          value={activeGrants.length}
          hint={awaitingDoctor.length ? `${awaitingDoctor.length} waiting for a reply` : activeGrants.length ? 'All answered' : 'Nothing shared'}
          to="/doctor-sharing"
        />
        <Stat
          icon={PackageOpen}
          label="Need refill"
          value={lowStock.length}
          hint={lowStock.length ? `${LOW_STOCK} or fewer doses left` : 'Stock is fine'}
          to="/medications"
          tone={lowStock.length ? 'amber' : 'calm'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's doses */}
        <section className="lg:col-span-2 bg-white rounded-2xl p-5 space-y-3 border border-line">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Today's medicines</h2>
            <Link to="/medications" className="text-xs font-semibold text-brand-600 flex items-center gap-0.5">
              All medicines <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {doseError && <p className="text-sm text-rose-700 font-semibold">{doseError}</p>}
          {loading ? (
            <Skeleton rows={4} />
          ) : schedule.length === 0 ? (
            <p className="text-sm text-slate-500">
              No doses scheduled for today.{' '}
              <Link to="/medications" className="font-semibold text-brand-600">
                Add a medicine
              </Link>
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {schedule.map((d) => {
                const key = `${d.medicationId}-${d.slot}`;
                return (
                  <div key={key} className="py-2.5 flex items-center gap-3">
                    {d.status === 'taken' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : d.status === 'missed' || d.status === 'skipped' ? (
                      <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900">
                        {d.medicineName} <span className="font-normal text-slate-500">{d.dosage}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {memberName(d.member)} • {d.slot}
                        {d.time ? ` ${fmtTime(d.time)}` : ''}
                        {d.foodRelation && d.foodRelation !== 'Anytime' ? ` • ${labelOf(d.foodRelation)}` : ''}
                      </div>
                    </div>
                    {d.status === 'pending' ? (
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          disabled={busyDose === key}
                          onClick={() => markDose(d, 'taken')}
                          className="px-2.5 py-1 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          Taken
                        </button>
                        <button
                          disabled={busyDose === key}
                          onClick={() => markDose(d, 'missed')}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer"
                        >
                          Missed
                        </button>
                      </div>
                    ) : (
                      <span className={`text-xs font-semibold shrink-0 ${d.status === 'taken' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {d.status === 'taken' ? 'Taken' : 'Missed'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Things to act on, then allergies to keep in mind */}
        <section className="bg-white rounded-2xl p-5 space-y-4 border border-line">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Needs attention</h2>
            {lowStock.length === 0 && declined.length === 0 && awaitingDoctor.length === 0 ? (
              <p className="text-sm text-slate-600 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> Nothing to do right now.
              </p>
            ) : (
              <ul className="space-y-2">
                {lowStock.map((m) => (
                  <li key={m._id}>
                    <Link
                      to="/medications"
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 hover:border-amber-300 text-sm"
                    >
                      <PackageOpen className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        <strong className="block text-amber-950">Refill {m.medicineName}</strong>
                        <span className="block text-amber-900">
                          {m.stockLeft} left for {memberName(m.memberId)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
                {awaitingDoctor.map((g) => (
                  <li key={g._id}>
                    <Link
                      to="/doctor-sharing"
                      className="flex items-start gap-2.5 p-3 rounded-xl border border-line hover:border-brand-300 text-sm"
                    >
                      <Share2 className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        <strong className="block text-slate-900">Waiting for {g.doctorName}</strong>
                        <span className="block text-slate-600">Request for {g.memberId?.fullName || 'a family member'}</span>
                      </span>
                    </Link>
                  </li>
                ))}
                {declined.map((g) => (
                  <li key={g._id}>
                    <Link
                      to="/doctor-sharing"
                      className="flex items-start gap-2.5 p-3 rounded-xl border border-line hover:border-brand-300 text-sm"
                    >
                      <XCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        <strong className="block text-slate-900">{g.doctorName} declined</strong>
                        <span className="block text-slate-600">
                          {g.memberId?.fullName}: {g.rejectionReason}
                          {g.referralDoctor ? ` Suggested: ${g.referralDoctor}` : ''}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {criticalAllergies.length > 0 && (
            <div className="space-y-2 pt-4 border-t border-line">
              <h3 className="text-sm font-semibold text-slate-900">Serious allergies</h3>
              <ul className="divide-y divide-line">
                {criticalAllergies.map((a) => (
                  <li key={a._id} className="py-2 flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900">{a.title}</span>
                      <span className="block text-slate-600">{memberName(a.memberId)}</span>
                    </span>
                    <SeverityLabel severity={a.severity} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Link
            to={members?.[0]?.emergencyCode ? `/emergency/${members[0].emergencyCode}` : '/members'}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
          >
            <Siren className="w-4 h-4" /> Emergency profile
          </Link>
        </section>
      </div>

      {/* Members */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Family</h2>
          <Link to="/members" className="text-xs font-semibold text-brand-600 flex items-center gap-0.5">
            Manage <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(members || []).map((m) => {
            const s = perMember[String(m._id)] || { total: 0, taken: 0, allergies: 0, conditions: 0 };
            const age = getAgeYears(m.dateOfBirth);
            return (
              <button
                key={m._id}
                onClick={() => setOpenMember(m)}
                className="bg-white rounded-2xl p-4 hover:border-brand-300 transition-shadow text-left space-y-3 cursor-pointer border border-line"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 font-semibold flex items-center justify-center text-sm shrink-0">
                    {getInitials(m.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{m.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {[m.relation, age !== null && age !== undefined ? `${age} yrs` : null, m.bloodGroup && m.bloodGroup !== 'Unknown' ? m.bloodGroup : null]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-600 space-y-0.5">
                  <div>{s.total ? `Doses today: ${s.taken}/${s.total}` : 'No doses today'}</div>
                  <div>
                    {s.allergies} {s.allergies === 1 ? 'allergy' : 'allergies'} • {s.conditions}{' '}
                    {s.conditions === 1 ? 'condition' : 'conditions'}
                  </div>
                </div>
                {s.total > 0 && (
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-brand-600" style={{ width: `${Math.round((s.taken / s.total) * 100)}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Doctor notes */}
      <section className="bg-white rounded-2xl p-5 space-y-3 border border-line">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-brand-600" /> Latest from doctors
          </h2>
          <Link to="/doctor-sharing" className="text-xs font-semibold text-brand-600 flex items-center gap-0.5">
            Doctor sharing <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {recentNotes.length === 0 ? (
          <p className="text-sm text-slate-500">
            No notes yet. When you share a record and the doctor writes back, it shows up here.{' '}
            <Link to="/doctor-sharing" className="font-semibold text-brand-700 hover:underline">
              Share a record
            </Link>
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentNotes.map((n) => (
              <div key={n._id} className="p-3 rounded-xl border border-brand-100 bg-brand-50 text-sm">
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>
                    <strong className="text-slate-800">{n.doctorName}</strong> about {n.member?.fullName}
                  </span>
                  <span>{fmtDateTime(n.createdAt)}</span>
                </div>
                <p className="text-slate-700 whitespace-pre-line line-clamp-4">{n.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {openMember && (
        <MemberHealthModal
          isOpen
          member={openMember}
          onClose={() => setOpenMember(null)}
          onChanged={() => {
            load();
            refreshMembers?.();
          }}
        />
      )}
    </div>
  );
}
