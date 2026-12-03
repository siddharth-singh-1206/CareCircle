import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pill,
  Plus,
  Pencil,
  Trash2,
  Pause,
  Play,
  PackagePlus,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/Dialog';
import Skeleton from '../components/Skeleton';
import useModal from '../hooks/useModal';
import { fmtTime, fmtClock, labelOf } from '../utils/format';
import usePageTitle from '../hooks/usePageTitle';
import MemberAvatar, { memberTone } from '../components/MemberAvatar';

export const SLOTS = ['Morning', 'Afternoon', 'Evening', 'Night'];
const SLOT_ICON = { Morning: Sunrise, Afternoon: Sun, Evening: Sunset, Night: Moon };
const SLOT_DEFAULT_TIME = { Morning: '08:00', Afternoon: '13:00', Evening: '18:00', Night: '21:00' };
const FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Four times daily', 'Weekly', 'As needed (SOS)'];
const FOOD = ['Anytime', 'Before Meal', 'After Meal', 'With Meal', 'Empty Stomach'];
const LOW_STOCK = 5;

// Local calendar date (YYYY-MM-DD), not UTC.
export const localDate = () => new Date().toLocaleDateString('en-CA');

const EMPTY_FORM = {
  memberId: '',
  medicineName: '',
  dosage: '',
  frequency: 'Once daily',
  slots: { Morning: '', Afternoon: '', Evening: '', Night: '' }, // '' = not selected, else HH:MM
  foodRelation: 'Anytime',
  purpose: '',
  prescribedBy: '',
  startDate: localDate(),
  endDate: '',
  stockLeft: '',
};

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all';
const labelCls = 'block text-sm font-semibold text-slate-700 mb-1.5';

export default function Medications() {
  usePageTitle('Medicines');
  const dialog = useDialog();
  const { members } = useAuth();
  const [meds, setMeds] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('all');
  const [notice, setNotice] = useState(null);
  const [busyDose, setBusyDose] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  useModal(showModal, () => setShowModal(false));

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4500);
  };

  const load = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([
        api.get('/medications'),
        api.get('/medications/schedule/today', { params: { date: localDate() } }),
      ]);
      setMeds(m.data.medications || []);
      setSchedule(s.data.schedule || []);
      setLoadError('');
      window.dispatchEvent(new Event('carecircle:doses-changed'));
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load medicines. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const memberName = useCallback(
    (id) => (members || []).find((m) => String(m._id) === String(id?._id || id))?.fullName || 'Unknown member',
    [members]
  );

  const visibleSchedule = schedule.filter((d) => filter === 'all' || String(d.member?._id) === filter);
  const visibleMeds = meds.filter((m) => filter === 'all' || String(m.memberId) === filter);
  const takenCount = visibleSchedule.filter((d) => d.status === 'taken').length;

  const medsByMember = useMemo(() => {
    const groups = {};
    visibleMeds.forEach((m) => {
      const key = String(m.memberId);
      (groups[key] = groups[key] || []).push(m);
    });
    return groups;
  }, [visibleMeds]);

  // ---- dose logging
  const logDose = async (dose, status) => {
    const key = `${dose.medicationId}-${dose.slot}`;
    setBusyDose(key);
    try {
      await api.post(`/medications/${dose.medicationId}/log`, { date: localDate(), timeSlot: dose.slot, status });
      await load();
      window.dispatchEvent(new Event('carecircle:doses-changed'));
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not record the dose. Please try again.');
    } finally {
      setBusyDose('');
    }
  };

  // ---- add / edit
  const openAdd = (forMemberId) => {
    setEditing(null);
    const memberId = typeof forMemberId === 'string' ? forMemberId : filter !== 'all' ? filter : members?.[0]?._id || '';
    setForm({ ...EMPTY_FORM, memberId, startDate: localDate() });
    setFormError('');
    setShowModal(true);
  };

  const openEdit = (med) => {
    const slots = { Morning: '', Afternoon: '', Evening: '', Night: '' };
    (med.timingSlots || []).forEach((t) => {
      if (SLOTS.includes(t.slot)) slots[t.slot] = t.time || SLOT_DEFAULT_TIME[t.slot];
    });
    setEditing(med);
    setForm({
      memberId: String(med.memberId),
      medicineName: med.medicineName || '',
      dosage: med.dosage || '',
      frequency: med.frequency || 'Once daily',
      slots,
      foodRelation: med.foodRelation || 'Anytime',
      purpose: med.purpose || '',
      prescribedBy: med.prescribedBy || '',
      startDate: med.startDate ? String(med.startDate).slice(0, 10) : '',
      endDate: med.endDate ? String(med.endDate).slice(0, 10) : '',
      stockLeft: typeof med.stockLeft === 'number' ? String(med.stockLeft) : '',
    });
    setFormError('');
    setShowModal(true);
  };

  const toggleSlot = (slot) =>
    setForm((f) => ({ ...f, slots: { ...f.slots, [slot]: f.slots[slot] ? '' : SLOT_DEFAULT_TIME[slot] } }));

  const isSOS = form.frequency === 'As needed (SOS)';
  const selectedSlots = SLOTS.filter((s) => form.slots[s]);

  const submit = async (e) => {
    e.preventDefault();
    if (!isSOS && selectedSlots.length === 0) {
      setFormError('Choose at least one time of day.');
      return;
    }
    if (form.endDate && form.startDate && form.endDate < form.startDate) {
      setFormError('End date cannot be before the start date.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      memberId: form.memberId,
      medicineName: form.medicineName.trim(),
      dosage: form.dosage.trim(),
      frequency: form.frequency,
      timingSlots: isSOS ? [] : selectedSlots.map((slot) => ({ slot, time: form.slots[slot] })),
      foodRelation: form.foodRelation,
      purpose: form.purpose.trim(),
      prescribedBy: form.prescribedBy.trim(),
      startDate: form.startDate || undefined,
      endDate: form.endDate || null,
      stockLeft: form.stockLeft === '' ? null : Number(form.stockLeft),
    };
    try {
      if (editing) {
        await api.put(`/medications/${editing._id}`, payload);
        showNotice('success', `${payload.medicineName} was updated.`);
      } else {
        await api.post('/medications', payload);
        showNotice('success', `${payload.medicineName} was added for ${memberName(payload.memberId)}.`);
      }
      setShowModal(false);
      await load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  // ---- other actions
  const toggleActive = async (med) => {
    try {
      await api.put(`/medications/${med._id}`, { isActive: !med.isActive });
      showNotice('success', `${med.medicineName} ${med.isActive ? 'paused' : 'resumed'}.`);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not update the medicine.');
    }
  };

  const refill = async (med) => {
    const input = await dialog.prompt({
      title: `Refill ${med.medicineName}`,
      body: typeof med.stockLeft === 'number' ? `${med.stockLeft} doses left now.` : undefined,
      label: 'Doses added',
      defaultValue: '30',
      inputType: 'number',
      confirmLabel: 'Add to stock',
      validate: (v) => {
        const n = Number(v);
        return Number.isInteger(n) && n > 0 && n <= 1000 ? '' : 'Enter a whole number between 1 and 1000.';
      },
    });
    if (input === null) return;
    const qty = Number(input);
    try {
      await api.put(`/medications/${med._id}`, { stockLeft: (typeof med.stockLeft === 'number' ? med.stockLeft : 0) + qty });
      showNotice('success', `Added ${qty} doses to ${med.medicineName}.`);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not update stock.');
    }
  };

  const remove = async (med) => {
    if (!(await dialog.confirm({ title: `Delete ${med.medicineName}?`, body: 'Its dose history will be deleted too.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/medications/${med._id}`);
      showNotice('success', `${med.medicineName} was deleted.`);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not delete the medicine.');
    }
  };

  const hasMembers = members && members.length > 0;

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Medicines</h1>
          <p className="text-base text-slate-600 mt-1">Today's doses and every family member's medicines in one place.</p>
        </div>
        <button
          onClick={openAdd}
          disabled={!hasMembers}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-900 hover:bg-brand-800 disabled:opacity-50 text-white rounded-xl text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add medicine</span>
        </button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-24 lg:bottom-5 right-5 left-5 sm:left-auto sm:max-w-sm z-[55] px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-pop border ${
            notice.type === 'error' ? 'bg-red-50 text-red-900 border-red-200' : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          {notice.type === 'error' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}
      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {/* Member filter */}
      {hasMembers && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 mr-1">Show:</span>
          {[{ _id: 'all', fullName: 'Everyone' }, ...members].map((m) => {
            const id = String(m._id);
            const count = id === 'all' ? meds.length : meds.filter((x) => String(x.memberId) === id).length;
            return (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                  filter === id ? 'bg-brand-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {m.fullName} <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {!hasMembers && !loading && (
        <div className="bg-white rounded-2xl p-8 text-center text-base text-slate-500 border border-line">
          Add a family member first, then you can add their medicines.
        </div>
      )}

      {/* Today's doses */}
      {hasMembers && (
        <section className="bg-white rounded-2xl p-5 sm:p-6 space-y-4 border border-line">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Today's doses</h2>
              <p className="text-xs text-slate-500">
                {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
            </div>
            {visibleSchedule.length > 0 && (
              <span className="px-3 py-1 rounded-full bg-brand-50 text-brand-600 text-sm font-semibold">
                {takenCount} / {visibleSchedule.length} taken
              </span>
            )}
          </div>

          {loading ? (
            <Skeleton rows={3} />
          ) : visibleSchedule.length === 0 ? (
            <p className="text-sm text-slate-500 italic">No scheduled doses today.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
              {SLOTS.map((slot) => {
                const doses = visibleSchedule.filter((d) => d.slot === slot);
                if (doses.length === 0) return null;
                const Icon = SLOT_ICON[slot];
                return (
                  <div key={slot} className="space-y-2">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                      <Icon className="w-4 h-4 text-brand-600" />
                      <span>{slot}</span>
                    </div>
                    {doses.map((d) => {
                      const key = `${d.medicationId}-${d.slot}`;
                      const busy = busyDose === key;
                      return (
                        <div
                          key={key}
                          className={`p-3 rounded-2xl border text-sm space-y-2 ${
                            d.status === 'taken'
                              ? 'bg-emerald-50 border-emerald-200'
                              : d.status === 'missed'
                              ? 'bg-white border-slate-300'
                              : 'bg-white border-line'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-slate-900">{d.medicineName}</strong>
                              {d.time && <span className="text-sm tabular-nums text-slate-600 whitespace-nowrap">{fmtTime(d.time)}</span>}
                            </div>
                            <span className="text-xs text-slate-500">
                              <span className={`inline-block w-2 h-2 rounded-full mr-1.5 align-middle ${memberTone(d.member).dot}`} aria-hidden="true" />
                              {d.dosage} • {d.member?.fullName}
                              {d.foodRelation && d.foodRelation !== 'Anytime' ? ` • ${labelOf(d.foodRelation)}` : ''}
                            </span>
                          </div>
                          {d.status === 'pending' ? (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                disabled={busy}
                                onClick={() => logDose(d, 'taken')}
                                className="py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Taken
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => logDose(d, 'missed')}
                                className="py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Missed
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between">
                              <span
                                className={`inline-flex items-center gap-1 text-sm font-semibold animate-settle ${
                                  d.status === 'taken' ? 'text-emerald-800' : 'text-slate-600'
                                }`}
                              >
                                {d.status === 'taken' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                {d.status === 'taken' ? 'Taken' : d.status === 'missed' ? 'Missed' : 'Skipped'}
                                {d.takenAt && (
                                  <span className="font-normal text-slate-500">
                                    {' '}
                                    at {fmtClock(d.takenAt)}
                                  </span>
                                )}
                              </span>
                              <button
                                disabled={busy}
                                onClick={() => logDose(d, 'pending')}
                                className="text-sm font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                                aria-label={`Undo: ${d.medicineName} goes back to not given`}
                              >
                                Undo
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Medicines per member */}
      {hasMembers &&
        !loading &&
        members
          .filter((m) => filter === 'all' || String(m._id) === filter)
          .map((member) => {
            const list = medsByMember[String(member._id)] || [];
            return (
              <section key={member._id} className="bg-white rounded-2xl p-5 sm:p-6 space-y-3 border border-line">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2.5 text-lg font-semibold text-slate-900">
                    <MemberAvatar member={member} size="sm" />
                    <span>
                      {member.fullName} <span className="text-base text-slate-500 font-normal">• {member.relation}</span>
                    </span>
                  </h2>
                  <span className="text-xs font-semibold text-slate-500">
                    {list.filter((x) => x.isActive).length} active
                  </span>
                </div>
                {list.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-line">
                    <p className="text-sm text-slate-600">No medicines for {member.fullName.split(' ')[0]} yet.</p>
                    <button type="button" onClick={() => openAdd(String(member._id))} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-line text-brand-800 text-sm font-semibold cursor-pointer">
                      <Plus className="w-4 h-4" /> Add medicine
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {list.map((med) => {
                      const tracked = typeof med.stockLeft === 'number';
                      const low = tracked && med.stockLeft <= LOW_STOCK;
                      return (
                        <div
                          key={med._id}
                          className={`p-4 rounded-2xl border space-y-2 ${
                            med.isActive ? 'bg-white border-line' : 'bg-canvas border-line opacity-75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <Pill className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                                <strong className="text-base text-slate-900 leading-snug">{med.medicineName}</strong>
                              </div>
                              <span className="text-xs text-slate-500">
                                {med.dosage} • {med.frequency}
                              </span>
                            </div>
                            {!med.isActive && (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-600 text-xs font-semibold shrink-0">
                                Paused
                              </span>
                            )}
                          </div>

                          {med.timingSlots?.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {med.timingSlots.map((t) => (
                                <span key={t.slot} className="px-2 py-0.5 rounded-lg bg-brand-50 text-brand-600 text-xs font-semibold">
                                  {t.slot}
                                  {t.time ? ` ${fmtTime(t.time)}` : ''}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="text-xs text-slate-500 space-y-0.5">
                            {med.foodRelation && med.foodRelation !== 'Anytime' && <div>{labelOf(med.foodRelation)}</div>}
                            {med.purpose && <div>For: {med.purpose}</div>}
                            {med.prescribedBy && <div>Prescribed by: {med.prescribedBy}</div>}
                            {med.endDate && <div>Until: {new Date(med.endDate).toLocaleDateString()}</div>}
                          </div>

                          {tracked && (
                            <div
                              className={`text-xs font-semibold flex items-center gap-1 ${
                                low ? 'text-rose-700' : 'text-slate-600'
                              }`}
                            >
                              {low && <AlertTriangle className="w-3.5 h-3.5" />}
                              {med.stockLeft} doses left{low ? ' – refill soon' : ''}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-line">
                            <button type="button" onClick={() => openEdit(med)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:text-brand-800 hover:bg-slate-100 cursor-pointer">
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button type="button" onClick={() => toggleActive(med)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:text-brand-800 hover:bg-slate-100 cursor-pointer">
                              {med.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                              {med.isActive ? 'Pause' : 'Resume'}
                            </button>
                            <button type="button" onClick={() => refill(med)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:text-brand-800 hover:bg-slate-100 cursor-pointer">
                              <PackagePlus className="w-3.5 h-3.5" /> Refill
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(med)}
                              aria-label={`Delete ${med.medicineName}`}
                              title="Delete"
                              className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer ml-auto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

      {/* Add / Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-pop max-h-[92vh] overflow-y-auto space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">{editing ? `Edit ${editing.medicineName}` : 'Add medicine'}</h2>
            <form onSubmit={submit} className="space-y-3.5">
              <div>
                <label className={labelCls}>For</label>
                <select
                  required
                  disabled={Boolean(editing)}
                  className={inputCls}
                  value={form.memberId}
                  onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                >
                  {(members || []).map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.fullName} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Medicine name</label>
                  <input
                    required
                    maxLength={120}
                    className={inputCls}
                    placeholder="e.g. Metformin"
                    value={form.medicineName}
                    onChange={(e) => setForm({ ...form, medicineName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Dose</label>
                  <input
                    required
                    maxLength={60}
                    className={inputCls}
                    placeholder="e.g. 500 mg, 1 tablet"
                    value={form.dosage}
                    onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>How often</label>
                  <select className={inputCls} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                    {FREQUENCIES.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>With food</label>
                  <select className={inputCls} value={form.foodRelation} onChange={(e) => setForm({ ...form, foodRelation: e.target.value })}>
                    {FOOD.map((f) => (
                      <option key={f} value={f}>
                        {labelOf(f)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!isSOS && (
                <div>
                  <label className={labelCls}>Times of day</label>
                  <div className="grid grid-cols-2 gap-2">
                    {SLOTS.map((slot) => {
                      const on = Boolean(form.slots[slot]);
                      return (
                        <div
                          key={slot}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
                            on ? 'border-brand-600 bg-brand-50/50' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <input type="checkbox" checked={on} onChange={() => toggleSlot(slot)} id={`slot-${slot}`} />
                          <label htmlFor={`slot-${slot}`} className="text-sm font-semibold text-slate-700 flex-1 cursor-pointer">
                            {slot}
                          </label>
                          {on && (
                            <input
                              type="time"
                              className="text-xs bg-transparent focus:outline-none"
                              value={form.slots[slot]}
                              onChange={(e) => setForm({ ...form, slots: { ...form.slots, [slot]: e.target.value } })}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {form.frequency === 'Weekly' && (
                    <p className="text-xs text-slate-500 mt-1">Weekly medicines are due on the same weekday as the start date.</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Start date</label>
                  <input type="date" className={inputCls} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls}>End date (optional)</label>
                  <input type="date" className={inputCls} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Purpose (optional)</label>
                  <input
                    maxLength={120}
                    className={inputCls}
                    placeholder="e.g. Blood pressure"
                    value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Prescribed by (optional)</label>
                  <input
                    maxLength={120}
                    className={inputCls}
                    value={form.prescribedBy}
                    onChange={(e) => setForm({ ...form, prescribedBy: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Doses in stock (optional)</label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  className={inputCls}
                  placeholder="Leave empty if you don't want stock tracking"
                  value={form.stockLeft}
                  onChange={(e) => setForm({ ...form, stockLeft: e.target.value })}
                />
              </div>

              {formError && <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-800 text-sm font-semibold">{formError}</div>}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 text-sm font-semibold bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white rounded-xl cursor-pointer"
                >
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Add medicine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
