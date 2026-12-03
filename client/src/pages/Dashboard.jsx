import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Check,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Share2,
  CheckCircle2,
  XCircle,
  MessageSquare,
  PackageOpen,
  Plus,
  ChevronRight,
  Siren,
  Bell,
  Pill,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import MemberHealthModal from '../components/MemberHealthModal';
import { getAgeYears } from './FamilyMembers';
import { localDate, SLOTS } from './Medications';
import MemberAvatar, { memberTone } from '../components/MemberAvatar';
import SeverityLabel from '../components/SeverityLabel';
import Skeleton from '../components/Skeleton';
import { fmtDateTime, fmtTime, labelOf } from '../utils/format';
import usePageTitle from '../hooks/usePageTitle';
import SetupChecklist from '../components/SetupChecklist';

const LOW_STOCK = 5;
const SEVERITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };


const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

// Today's progress as a ring: teal while doses are due, green when all are taken.
const DoseRing = ({ taken, total }) => {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = total ? taken / total : 0;
  const done = total > 0 && taken === total;
  return (
    <div className="relative w-20 h-20 shrink-0" role="img" aria-label={total ? `${taken} of ${total} doses taken` : 'No doses today'}>
      <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
        <circle cx="40" cy="40" r={r - 4} className="fill-brand-50" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" className="stroke-brand-100" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className={`transition-[stroke-dashoffset] duration-500 ${done ? 'stroke-emerald-600' : 'stroke-brand-600'}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        {done ? (
          <Check className="w-7 h-7 text-emerald-700" />
        ) : (
          <span className="flex items-center gap-1.5">
            <Pill className="w-5 h-5 text-brand-700" aria-hidden="true" />
            <span className="flex flex-col items-center">
              <span className="text-xl font-bold text-slate-900 tabular-nums">{taken}</span>
              <span className="text-xs text-slate-600 tabular-nums">of {total}</span>
            </span>
          </span>
        )}
      </div>
    </div>
  );
};

const SLOT_ICONS = { Morning: Sunrise, Afternoon: Sun, Evening: Sunset, Night: Moon };

export default function Dashboard() {
  usePageTitle('Dashboard');
  const { user, members, refreshMembers } = useAuth();
  const [schedule, setSchedule] = useState([]);
  const [records, setRecords] = useState([]);
  const [medications, setMedications] = useState([]);
  const [grants, setGrants] = useState([]);
  const [docCount, setDocCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyDose, setBusyDose] = useState('');
  const [doseError, setDoseError] = useState('');
  const [openMember, setOpenMember] = useState(null);

  const load = useCallback(async () => {
    try {
      const [sch, rec, med, sh, docs] = await Promise.all([
        api.get('/medications/schedule/today', { params: { date: localDate() } }),
        api.get('/records'),
        api.get('/medications', { params: { activeOnly: 'true' } }),
        api.get('/shares'),
        api.get('/documents').catch(() => null),
      ]);
      setSchedule(sch.data.schedule || []);
      setRecords(rec.data.records || []);
      setMedications(med.data.medications || []);
      setGrants(sh.data.grants || []);
      if (docs) setDocCount((docs.data.documents || []).length);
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

  const setupSteps = [
    { label: 'Add a family member', hint: 'Start with the people you look after.', to: '/members', action: 'Add', done: hasMembers },
    { label: 'Add a medicine', hint: 'Doses then show up here each day.', to: '/medications', action: 'Add', done: medications.length > 0 },
    {
      label: 'Note allergies or conditions',
      hint: 'Open a profile on the Members page. Responders see these first.',
      to: '/members',
      action: 'Open',
      done: records.length > 0,
    },
    { label: 'Upload a report or prescription', hint: 'Kept private to your family.', to: '/documents', action: 'Upload', done: docCount !== null && docCount > 0 },
  ];
  const checklist = !loading && docCount !== null && (
    <SetupChecklist steps={setupSteps} userId={user?._id || user?.id} firstName={firstName} />
  );

  if (!loading && !hasMembers) {
    return (
      <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-3xl mx-auto">
        {checklist || (
          <div className="bg-white rounded-2xl p-8 text-center space-y-4 border border-line">
            <Users className="w-10 h-10 text-brand-600 mx-auto" />
            <h1 className="text-xl font-bold text-slate-900">Welcome{firstName ? `, ${firstName}` : ''}</h1>
            <Link
              to="/members"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-900 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold"
            >
              <Plus className="w-4 h-4" /> Add a family member
            </Link>
          </div>
        )}
      </div>
    );
  }

  const memberOf = (m) => {
    const id = String(m?._id || m || '');
    return members?.find((x) => String(x._id) === id) || (typeof m === 'object' ? m : { _id: id });
  };
  const bySlot = SLOTS.map((slot) => ({ slot, doses: schedule.filter((d) => d.slot === slot) })).filter((g) => g.doses.length);
  const allDone = schedule.length > 0 && pending.length === 0;

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-base text-slate-600">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}{' '}
            <span aria-hidden="true">👋</span>
          </h1>
        </div>
        {/* The circle: everyone you look after, at a glance */}
        <div className="flex items-center -space-x-2" aria-label={`${members?.length || 0} family members`}>
          {(members || []).slice(0, 6).map((m) => (
            <button
              key={m._id}
              type="button"
              onClick={() => setOpenMember(m)}
              className="rounded-full ring-[3px] ring-canvas hover:-translate-y-0.5 transition-transform cursor-pointer"
              title={m.fullName}
              aria-label={`Open ${m.fullName}`}
            >
              <MemberAvatar member={m} size="md" className="!rounded-full" />
            </button>
          ))}
        </div>
      </header>

      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-900">{loadError}</div>}

      {checklist}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Today: the day's doses from morning to night */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-line overflow-hidden" aria-labelledby="today-heading">
          <div className="p-5 sm:p-6 flex items-center gap-5 border-b border-line">
            <DoseRing taken={taken} total={schedule.length} />
            <div className="min-w-0 flex-1">
              <h2 id="today-heading" className="text-xl font-bold text-slate-900">
                Today's medicines
              </h2>
              <p className={`text-base ${allDone ? 'text-emerald-800 font-semibold' : 'text-slate-600'}`}>
                {loading
                  ? 'Loading…'
                  : schedule.length === 0
                  ? 'Nothing scheduled today.'
                  : allDone
                  ? 'Every dose is taken. Well done.'
                  : `${pending.length} of ${schedule.length} still to give`}
              </p>
            </div>
            <Link to="/medications" className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline shrink-0">
              All medicines <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {doseError && <p className="px-6 pt-4 text-sm text-red-700 font-semibold">{doseError}</p>}

          {loading ? (
            <div className="p-6">
              <Skeleton rows={4} />
            </div>
          ) : schedule.length === 0 ? (
            <div className="p-6 text-base text-slate-600">
              No doses are scheduled for today.{' '}
              <Link to="/medications" className="font-semibold text-brand-700 hover:underline">
                Add a medicine
              </Link>
            </div>
          ) : (
            <ol className="p-3 sm:p-4">
              {bySlot.map(({ slot, doses }) => {
                const Icon = SLOT_ICONS[slot];
                return (
                  <li key={slot} className="relative sm:pl-10 pb-2 last:pb-0">
                    {/* timeline rail */}
                    <span className="hidden sm:block absolute left-[19px] top-9 bottom-0 w-px bg-line" aria-hidden="true" />
                    <span className="hidden sm:flex absolute left-1.5 top-1.5 w-7 h-7 rounded-full bg-white text-brand-600 items-center justify-center" aria-hidden="true">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="text-base font-semibold text-slate-800 pt-2.5 pb-1 px-2.5 sm:px-0">{slot}</h3>
                    <ul className="space-y-1">
                      {doses.map((d) => {
                        const key = `${d.medicationId}-${d.slot}`;
                        const who = memberOf(d.member);
                        return (
                          <li
                            key={key}
                            className={`flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 p-2.5 rounded-xl transition-colors duration-300 ${d.status === 'taken' ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}`}
                          >
                            <MemberAvatar member={who} name={memberName(d.member)} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className={`text-base font-semibold leading-snug ${d.status === 'taken' ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900'}`}>
                                {d.medicineName} <span className="font-normal text-slate-500 no-underline">{d.dosage}</span>
                              </div>
                              <div className="text-sm text-slate-600">
                                {memberName(d.member).split(' ')[0]}
                                {d.time ? ` • ${fmtTime(d.time)}` : ''}
                                {d.foodRelation && d.foodRelation !== 'Anytime' ? ` • ${labelOf(d.foodRelation)}` : ''}
                              </div>
                            </div>
                            {d.status === 'pending' ? (
                              <div className="flex gap-1.5 shrink-0 w-full sm:w-auto pl-11 sm:pl-0">
                                <button
                                  type="button"
                                  disabled={busyDose === key}
                                  onClick={() => markDose(d, 'taken')}
                                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                                  aria-label={`Mark ${d.medicineName} for ${memberName(d.member)} as taken`}
                                >
                                  <Check className="w-4 h-4" /> Taken
                                </button>
                                <button
                                  type="button"
                                  disabled={busyDose === key}
                                  onClick={() => markDose(d, 'missed')}
                                  className="px-3 py-2 rounded-lg bg-white border border-brand-200 hover:bg-brand-50 text-brand-800 text-sm font-semibold cursor-pointer"
                                  aria-label={`Mark ${d.medicineName} for ${memberName(d.member)} as missed`}
                                >
                                  Missed
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto pl-11 sm:pl-0">
                                <span
                                  className={`inline-flex items-center gap-1 text-sm font-semibold animate-settle ${
                                    d.status === 'taken' ? 'text-emerald-800' : 'text-slate-600'
                                  }`}
                                >
                                  {d.status === 'taken' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                  {d.status === 'taken' ? 'Taken' : 'Missed'}
                                </span>
                                <button
                                  type="button"
                                  disabled={busyDose === key}
                                  onClick={() => markDose(d, 'pending')}
                                  className="text-sm font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                                  aria-label={`Undo: ${d.medicineName} for ${memberName(d.member)} goes back to not given`}
                                >
                                  Undo
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Things to act on, then allergies to keep in mind */}
        <section className="bg-white rounded-2xl p-5 space-y-4 border border-line">
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-brand-800" aria-hidden="true" /> Needs attention
            </h2>
            {lowStock.length === 0 && declined.length === 0 && awaitingDoctor.length === 0 ? (
              <p className="text-sm text-brand-900 bg-brand-50 rounded-xl px-3.5 py-3 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" /> Nothing to do right now.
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
                    <Link to="/doctor-sharing" className="flex items-start gap-2.5 p-3 rounded-xl border border-line hover:border-brand-300 text-sm">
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
                    <Link to="/doctor-sharing" className="flex items-start gap-2.5 p-3 rounded-xl border border-line hover:border-brand-300 text-sm">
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
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-red-600" aria-hidden="true" /> Serious allergies
              </h3>
              <ul>
                {criticalAllergies.map((a) => (
                  <li key={a._id} className="py-2 flex items-center gap-3 text-sm">
                    <MemberAvatar member={memberOf(a.memberId)} name={memberName(a.memberId)} size="md" />
                    <span className="min-w-0 flex-1">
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
            className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-base font-semibold"
          >
            <Siren className="w-5 h-5" /> Emergency profile <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>

      {/* Your circle */}
      <section className="space-y-3" aria-labelledby="circle-heading">
        <div className="flex items-center justify-between">
          <h2 id="circle-heading" className="text-lg font-semibold text-slate-900">
            Your circle
          </h2>
          <Link to="/members" className="text-sm font-semibold text-brand-700 flex items-center gap-0.5 hover:underline">
            Manage <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(members || []).map((m) => {
            const s = perMember[String(m._id)] || { total: 0, taken: 0, allergies: 0, conditions: 0 };
            const age = getAgeYears(m.dateOfBirth);
            const tone = memberTone(m);
            const pct = s.total ? Math.round((s.taken / s.total) * 100) : 0;
            return (
              <button
                key={m._id}
                type="button"
                onClick={() => setOpenMember(m)}
                className={`bg-white rounded-2xl p-4 text-left space-y-3 cursor-pointer border border-line border-t-4 ${tone.bar} hover:shadow-pop transition-shadow`}
              >
                <div className="flex items-center gap-3">
                  <MemberAvatar member={m} size="lg" />
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-slate-900 truncate">{m.fullName}</div>
                    <div className="text-sm text-slate-600">
                      {[m.relation, age !== null && age !== undefined ? `${age} yrs` : null, m.bloodGroup && m.bloodGroup !== 'Unknown' ? m.bloodGroup : null]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  </div>
                </div>
                <div className="text-sm text-slate-600 space-y-0.5">
                  <div>{s.total ? `Doses today: ${s.taken} of ${s.total}` : 'No doses today'}</div>
                  <div>
                    {s.allergies} {s.allergies === 1 ? 'allergy' : 'allergies'} • {s.conditions}{' '}
                    {s.conditions === 1 ? 'condition' : 'conditions'}
                  </div>
                </div>
                {s.total > 0 && (
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                    <div className={`h-full rounded-full meter-fill ${pct === 100 ? 'bg-emerald-600' : tone.dot}`} style={{ width: `${pct}%` }} />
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
