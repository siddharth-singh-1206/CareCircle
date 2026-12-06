import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Phone,
  AlertTriangle,
  Stethoscope,
  Pill,
  History,
  QrCode,
  Activity,
  FileText,
  User,
  Printer,
  Plus,
  Trash2,
} from 'lucide-react';
import api from '../services/api';
import SeverityLabel from './SeverityLabel';
import Skeleton from './Skeleton';
import { useDialog } from './Dialog';
import useModal from '../hooks/useModal';
import { labelOf } from '../utils/format';
import MemberAvatar from './MemberAvatar';

const SEVERITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };

const isObjectId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);

const getAge = (dob) => {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
};

const fmtDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

const Section = ({ id, icon: Icon, iconClass, title, right, onAdd, addLabel, children }) => (
  <section id={id} className="bg-white rounded-2xl p-4 sm:p-5 border border-line space-y-3 scroll-mt-16">
    <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center shrink-0" aria-hidden="true">
          <Icon className={`w-4 h-4 ${iconClass}`} />
        </span>
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      </div>
      <div className="flex items-center gap-2">
        {right}
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-line hover:border-brand-300 text-brand-800 text-sm font-semibold cursor-pointer print:hidden"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{addLabel || 'Add'}</span>
          </button>
        )}
      </div>
    </div>
    {children}
  </section>
);

const DeleteBtn = ({ onClick, label = 'Delete' }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer shrink-0 print:hidden"
  >
    <Trash2 className="w-4 h-4" />
  </button>
);

const fieldCls =
  'w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-600';

const RECORD_LABEL = {
  allergy: 'allergy',
  chronic_condition: 'condition',
  vital: 'vitals reading',
  surgery: 'surgery / past treatment',
};

// Inline form for one health record type.
function RecordForm({ type, onSave, onCancel, saving, error }) {
  const [f, setF] = useState({ title: '', severity: 'High', diagnosedDate: '', notes: '', systolicBP: '', diastolicBP: '', sugarLevel: '', pulseRate: '', spO2: '', weightKg: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const today = new Date().toISOString().slice(0, 10);

  const submit = (e) => {
    e.preventDefault();
    if (type === 'vital') {
      const nums = {};
      ['systolicBP', 'diastolicBP', 'sugarLevel', 'pulseRate', 'spO2', 'weightKg'].forEach((k) => {
        if (f[k] !== '') nums[k] = Number(f[k]);
      });
      onSave({ type, title: 'Vitals reading', vitalData: nums, notes: f.notes.trim() });
      return;
    }
    const body = { type, title: f.title.trim(), notes: f.notes.trim() };
    if (type === 'allergy') body.severity = f.severity;
    if (f.diagnosedDate) body.diagnosedDate = f.diagnosedDate;
    onSave(body);
  };

  const vitalEmpty = type === 'vital' && ['systolicBP', 'diastolicBP', 'sugarLevel', 'pulseRate', 'spO2', 'weightKg'].every((k) => f[k] === '');
  const bpHalf = type === 'vital' && (f.systolicBP === '') !== (f.diastolicBP === '');

  return (
    <form onSubmit={submit} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 print:hidden">
      {type !== 'vital' && (
        <input
          className={fieldCls}
          required
          maxLength={120}
          placeholder={type === 'allergy' ? 'Allergic to (e.g. Penicillin, peanuts)' : type === 'surgery' ? 'Surgery or treatment (e.g. Appendectomy)' : 'Condition (e.g. Type 2 diabetes)'}
          value={f.title}
          onChange={set('title')}
        />
      )}
      {type === 'allergy' && (
        <select className={fieldCls} value={f.severity} onChange={set('severity')}>
          <option value="Critical">Critical – life-threatening (anaphylaxis)</option>
          <option value="High">High – serious reaction</option>
          <option value="Medium">Medium – moderate reaction</option>
          <option value="Low">Low – mild reaction</option>
        </select>
      )}
      {(type === 'chronic_condition' || type === 'surgery') && (
        <label className="block text-xs text-slate-500">
          {type === 'surgery' ? 'Date (optional)' : 'Diagnosed on (optional)'}
          <input type="date" max={today} className={fieldCls} value={f.diagnosedDate} onChange={set('diagnosedDate')} />
        </label>
      )}
      {type === 'vital' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[
            ['systolicBP', 'BP systolic', 50, 260],
            ['diastolicBP', 'BP diastolic', 30, 160],
            ['sugarLevel', 'Sugar (mg/dL)', 20, 700],
            ['pulseRate', 'Pulse (bpm)', 20, 250],
            ['spO2', 'SpO2 (%)', 50, 100],
            ['weightKg', 'Weight (kg)', 1, 400],
          ].map(([k, label, min, max]) => (
            <label key={k} className="block text-xs text-slate-500">
              {label}
              <input type="number" step="any" min={min} max={max} className={fieldCls} value={f[k]} onChange={set(k)} />
            </label>
          ))}
        </div>
      )}
      <input
        className={fieldCls}
        maxLength={500}
        placeholder={type === 'allergy' ? 'Reaction (optional)' : 'Notes (optional)'}
        value={f.notes}
        onChange={set('notes')}
      />
      {bpHalf && <p className="text-xs text-amber-700">Enter both blood pressure numbers.</p>}
      {error && <p className="text-xs text-rose-700 font-semibold">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || vitalEmpty || bpHalf}
          className="px-3.5 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
        >
          {saving ? 'Saving…' : `Save ${RECORD_LABEL[type]}`}
        </button>
      </div>
    </form>
  );
}

const Empty = ({ children }) => <p className="text-sm text-slate-500 italic">{children}</p>;

export default function MemberHealthModal({ isOpen, onClose, member, onSelectDashboardMember, onChanged }) {
  useModal(Boolean(isOpen), () => onClose());
  const dialog = useDialog();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const memberId = member && typeof member === 'object' ? String(member._id || '') : '';

  const [adding, setAdding] = useState(null); // record type being added
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    const [profileRes, sharesRes] = await Promise.all([
      api.get(`/members/${memberId}`),
      api.get('/shares').catch(() => ({ data: { grants: [] } })),
    ]);
    setData(profileRes.data);
    setNotes(
      (sharesRes.data.grants || [])
        .filter((g) => String(g.memberId?._id || g.memberId) === memberId)
        .flatMap((g) => (g.doctorNotes || []).map((n) => ({ ...n, grantDoctor: g.doctorName })))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    );
  }, [memberId]);

  useEffect(() => {
    if (!isOpen || !memberId) return;
    setAdding(null);
    if (!isObjectId(memberId)) {
      setData(null);
      setError('This profile has not been saved to your account yet.');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    load()
      .catch((err) => {
        if (cancelled) return;
        setData(null);
        setError(err.response?.data?.message || 'Could not load this profile. Check your connection and try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, memberId, load]);

  const startAdding = (type) => {
    setFormError('');
    setAdding(type);
  };

  const saveRecord = async (body) => {
    setSaving(true);
    setFormError('');
    try {
      await api.post('/records', { ...body, memberId });
      setAdding(null);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const deleteRecord = async (record, label) => {
    if (!(await dialog.confirm({ title: `Delete ${label}?`, body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/records/${record._id}`);
      await load();
      if (onChanged) onChanged();
    } catch (err) {
      await dialog.alert({ title: 'Could not delete', body: err.response?.data?.message || 'Please try again.', danger: true });
    }
  };

  const formFor = (type) =>
    adding === type ? (
      <RecordForm type={type} saving={saving} error={formError} onSave={saveRecord} onCancel={() => setAdding(null)} />
    ) : null;

  if (!isOpen || !member) return null;

  const m = data?.member || member;
  const age = getAge(m.dateOfBirth);
  const contact = m.emergencyContact || {};
  const doctor = m.primaryDoctor || {};
  const allergies = [...(data?.allergies || [])].sort(
    (a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9)
  );
  const conditions = data?.chronicConditions || [];
  const meds = data?.activeMeds || [];
  const vitals = data?.vitals || [];
  const docs = data?.recentDocs || [];
  const surgeries = data?.surgeries || [];
  const latestVital = vitals[0]?.vitalData || null;

  const handleOpenEmergency = () => {
    if (!m.emergencyCode) return;
    onClose();
    navigate(`/emergency/${m.emergencyCode}`);
  };

  const handleSwitchToDashboard = () => {
    if (onSelectDashboardMember) onSelectDashboardMember(m);
    onClose();
    navigate('/');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:static print:block print:p-0 print:bg-white print:overflow-visible"
      onClick={onClose}
    >
      <div
        className="print-scope bg-white w-full max-w-3xl rounded-2xl shadow-pop border border-line overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-brand-900 text-white p-5 sm:p-6 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <MemberAvatar member={m} size="xl" className="ring-4 ring-white/15 hidden sm:inline-flex" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{m.fullName}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-brand-50 text-sm font-semibold">{m.relation}</span>
              </div>
              <p className="text-sm text-white/80 mt-1 flex items-center gap-x-3 gap-y-1 flex-wrap">
                {age !== null && (
                  <span>
                    Age: <strong className="text-white font-semibold">{age} yrs</strong>
                  </span>
                )}
                <span>
                  Gender: <strong className="text-white font-semibold">{m.gender || '—'}</strong>
                </span>
                {m.bloodGroup && m.bloodGroup !== 'Unknown' && (
                  <span>
                    Blood: <strong className="text-white font-semibold">{m.bloodGroup}</strong>
                  </span>
                )}
                {m.emergencyCode && (
                  <span>
                    Code: <span className="tabular-nums text-white/90 font-semibold">{m.emergencyCode}</span>
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => window.print()}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="Print" aria-label="Print profile"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="Close" aria-label="Close profile"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-canvas flex-1 print:bg-white">
          {loading && <Skeleton rows={4} label="Loading profile" />}
          {error && <div className="px-4 py-3 rounded-xl bg-rose-50 text-rose-800 text-sm font-semibold">{error}</div>}

          {!loading && !error && (
            <>
              <nav
                aria-label="Profile sections"
                className="sticky -top-5 sm:-top-6 z-10 -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 py-3 bg-canvas/95 backdrop-blur border-b border-line flex gap-2 overflow-x-auto no-scrollbar print:hidden"
              >
                {[
                  ['mh-meds', 'Medicines', meds.length],
                  ['mh-allergies', 'Allergies', allergies.length],
                  ['mh-conditions', 'Conditions', conditions.length],
                  ['mh-history', 'Treatments', null],
                  ['mh-docs', 'Documents', docs.length],
                ].map(([id, label, n]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-line hover:border-brand-300 text-sm font-semibold text-slate-700 cursor-pointer"
                  >
                    {label}
                    {n !== null && <span className="text-slate-500 font-normal tabular-nums">{n}</span>}
                  </button>
                ))}
              </nav>
              {/* Emergency contact */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block">Emergency contact</span>
                    {contact.name || contact.phone ? (
                      <>
                        <span className="text-base font-semibold text-slate-900">
                          {contact.name || 'Unnamed'}
                          {contact.relation ? ` (${contact.relation})` : ''}
                        </span>
                        <span className="text-sm text-slate-500 block tabular-nums">{contact.phone || 'No phone number'}</span>
                      </>
                    ) : (
                      <span className="text-base font-semibold text-amber-700">Not added. Edit this member to add one.</span>
                    )}
                  </div>
                </div>
                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold transition-all shrink-0 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                )}
              </div>

              {/* Doctor & notes */}
              <Section icon={Stethoscope} iconClass="text-brand-700" title="Primary doctor & doctor notes">
                {doctor.name ? (
                  <div className="text-sm">
                    <h4 className="text-base font-semibold text-slate-900">{doctor.name}</h4>
                    {doctor.hospital && <p className="text-slate-600">{doctor.hospital}</p>}
                    {doctor.phone && <p className="text-slate-500 tabular-nums">{doctor.phone}</p>}
                  </div>
                ) : (
                  <Empty>No primary doctor added.</Empty>
                )}
                {notes.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1 pt-1">
                    {notes.map((n, i) => (
                      <div key={n._id || i} className="p-3 rounded-xl text-sm space-y-1 border bg-white border-brand-100">
                        <div className="flex items-center justify-between text-xs">
                          <strong className="text-slate-900">{n.doctorName || n.grantDoctor}</strong>
                          <span className="text-slate-500">{fmtDate(n.createdAt)}</span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{n.comment}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No doctor notes yet.</Empty>
                )}
              </Section>

              {/* Medications */}
              <Section
                id="mh-meds"
                icon={Pill}
                iconClass="text-brand-700"
                title="Active medicines"
                right={<span className="text-sm font-semibold text-slate-500">{meds.length}</span>}
              >
                {meds.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {meds.map((med) => (
                      <div key={med._id} className="p-3 rounded-xl border border-slate-200 bg-canvas space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-sm font-semibold text-slate-900">{med.medicineName}</strong>
                          <span className="px-2 py-0.5 rounded-lg bg-brand-50 text-brand-600 text-xs font-semibold tabular-nums shrink-0">
                            {med.dosage}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {med.frequency}
                          {med.timingSlots?.length ? ` • ${med.timingSlots.map((t) => t.slot).join(', ')}` : ''}
                          {med.foodRelation && med.foodRelation !== 'Anytime' ? ` • ${labelOf(med.foodRelation)}` : ''}
                        </p>
                        {med.purpose && <p className="text-xs text-slate-500">For: {med.purpose}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No active medicines recorded.</Empty>
                )}
              </Section>

              {/* Allergies */}
              <Section id="mh-allergies" icon={AlertTriangle} iconClass="text-red-600" title="Allergies" onAdd={() => startAdding('allergy')}>
                {formFor('allergy')}
                {allergies.length > 0 ? (
                  <div className="space-y-2">
                    {allergies.map((a) => (
                      <div key={a._id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-sm font-semibold text-slate-900">{a.title}</strong>
                          <div className="flex items-center gap-1">
                            <SeverityLabel severity={a.severity} />
                            <DeleteBtn onClick={() => deleteRecord(a, a.title)} />
                          </div>
                        </div>
                        {a.notes && <p className="text-xs text-slate-600 leading-relaxed">{a.notes}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No allergies recorded.</Empty>
                )}
              </Section>

              {/* Conditions & vitals */}
              <Section
                id="mh-conditions"
                icon={Activity}
                iconClass="text-brand-700"
                title="Conditions & latest vitals"
                right={
                  <button
                    type="button"
                    onClick={() => startAdding('vital')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer print:hidden"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Vitals</span>
                  </button>
                }
                onAdd={() => startAdding('chronic_condition')}
                addLabel="Condition"
              >
                {formFor('chronic_condition')}
                {formFor('vital')}
                {conditions.length > 0 ? (
                  <div className="space-y-2">
                    {conditions.map((c) => (
                      <div key={c._id} className="p-3 rounded-xl border border-line bg-white text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-slate-900 font-semibold block">{c.title}</strong>
                          <DeleteBtn onClick={() => deleteRecord(c, c.title)} />
                        </div>
                        <span className="text-slate-500 text-xs">
                          {c.diagnosedDate ? `Diagnosed ${fmtDate(c.diagnosedDate)}` : ''}
                          {c.isOngoing === false ? ' • Resolved' : ''}
                        </span>
                        {c.notes && <p className="text-xs text-slate-600 mt-0.5">{c.notes}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No chronic conditions recorded.</Empty>
                )}
                {latestVital ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm pt-1">
                    {latestVital.systolicBP && latestVital.diastolicBP && (
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <span className="text-slate-500 block text-xs">Blood pressure</span>
                        <strong>{latestVital.systolicBP}/{latestVital.diastolicBP} mmHg</strong>
                      </div>
                    )}
                    {latestVital.sugarLevel && (
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <span className="text-slate-500 block text-xs">Blood sugar</span>
                        <strong>{latestVital.sugarLevel} mg/dL</strong>
                      </div>
                    )}
                    {latestVital.pulseRate && (
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <span className="text-slate-500 block text-xs">Pulse</span>
                        <strong>{latestVital.pulseRate} bpm</strong>
                      </div>
                    )}
                    {latestVital.spO2 && (
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <span className="text-slate-500 block text-xs">SpO2</span>
                        <strong>{latestVital.spO2}%</strong>
                      </div>
                    )}
                    {latestVital.weightKg && (
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <span className="text-slate-500 block text-xs">Weight</span>
                        <strong>{latestVital.weightKg} kg</strong>
                      </div>
                    )}
                    <div className="p-2.5 rounded-lg bg-slate-50 flex items-start justify-between gap-1">
                      <div>
                        <span className="text-slate-500 block text-xs">Recorded</span>
                        <strong>{fmtDate(vitals[0].createdAt)}</strong>
                      </div>
                      <DeleteBtn onClick={() => deleteRecord(vitals[0], 'this vitals reading')} />
                    </div>
                  </div>
                ) : (
                  <Empty>No vitals recorded.</Empty>
                )}
              </Section>

              {/* History */}
              <Section id="mh-history" icon={History} iconClass="text-brand-800" title="Surgeries & past treatments" onAdd={() => startAdding('surgery')}>
                {formFor('surgery')}
                {surgeries.length > 0 ? (
                  <div className="space-y-2">
                    {surgeries.map((sx) => (
                      <div
                        key={sx._id}
                        className="p-3 rounded-xl border border-line bg-white text-sm flex items-center justify-between gap-2"
                      >
                        <div>
                          <strong className="text-slate-900 font-semibold block">{sx.title}</strong>
                          {sx.notes && <span className="text-slate-500 text-xs">{sx.notes}</span>}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {sx.diagnosedDate && (
                            <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold tabular-nums">
                              {new Date(sx.diagnosedDate).getFullYear()}
                            </span>
                          )}
                          <DeleteBtn onClick={() => deleteRecord(sx, sx.title)} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No surgeries or past treatments recorded.</Empty>
                )}
              </Section>

              {/* Recent documents */}
              <Section
                id="mh-docs"
                icon={FileText}
                iconClass="text-brand-700"
                title="Recent documents"
                right={<span className="text-sm font-semibold text-slate-500">{docs.length}</span>}
              >
                {docs.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {docs.map((d) => (
                      <div key={d._id} className="p-2.5 rounded-lg border border-slate-200/80 text-sm">
                        <span className="text-sm font-semibold text-brand-700 block">{labelOf(d.category)}</span>
                        <strong className="text-slate-800 text-xs block truncate" title={d.title}>
                          {d.title}
                        </strong>
                        <span className="text-xs text-slate-500">{fmtDate(d.recordDate)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty>No documents uploaded.</Empty>
                )}
              </Section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {m.emergencyCode && m.isEmergencyEnabled !== false ? (
            <button
              onClick={handleOpenEmergency}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold border border-rose-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-rose-600" />
              <span>Open emergency profile</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">Public emergency profile is turned off for this member.</span>
          )}
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {onSelectDashboardMember && (
              <button
                onClick={handleSwitchToDashboard}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                <span>Track in dashboard</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
