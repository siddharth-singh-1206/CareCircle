import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Share2,
  Plus,
  Copy,
  Check,
  Ban,
  Clock,
  Stethoscope,
  CheckCircle2,
  XCircle,
  Eye,
  MessageSquare,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export const CATEGORY_LABELS = {
  overview: 'Basic profile & blood group',
  medications: 'Current medicines',
  allergies: 'Allergies',
  chronic_conditions: 'Chronic conditions',
  vitals: 'Vitals (BP, sugar, pulse)',
  vaccinations: 'Vaccinations',
  prescriptions: 'Prescription documents',
  lab_reports: 'Lab reports & scans',
};
const SHAREABLE = ['medications', 'allergies', 'chronic_conditions', 'vitals', 'vaccinations', 'prescriptions', 'lab_reports'];
const VALIDITY = [
  [24, '24 hours'],
  [48, '2 days'],
  [168, '7 days'],
  [720, '30 days'],
];
const STATUS_STYLE = {
  pending: 'bg-amber-100 text-amber-800',
  active: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  revoked: 'bg-slate-200 text-slate-700',
  expired: 'bg-slate-200 text-slate-700',
};
const STATUS_LABEL = {
  pending: 'Waiting for doctor',
  active: 'Active',
  rejected: 'Declined',
  revoked: 'Revoked',
  expired: 'Expired',
};

const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008985] focus:bg-white transition-all';
const labelCls = 'block text-[11px] font-bold text-slate-700 uppercase mb-1';

const shareLink = (token) => `${window.location.origin}/doctor-access/${token}`;

export default function DoctorSharing() {
  const { members } = useAuth();
  const [params, setParams] = useSearchParams();
  const [grants, setGrants] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState('');
  const [created, setCreated] = useState(null); // last created grant needing a link handed over

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState(null);

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const load = useCallback(async () => {
    try {
      const [g, d, dc] = await Promise.all([
        api.get('/shares'),
        api.get('/auth/doctors').catch(() => ({ data: { doctors: [] } })),
        api.get('/documents').catch(() => ({ data: { documents: [] } })),
      ]);
      setGrants(g.data.grants || []);
      setDoctors(d.data.doctors || []);
      setDocs(dc.data.documents || []);
      window.dispatchEvent(new Event('carecircle:shares-changed'));
      setLoadError('');
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load your shares. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const blankForm = useCallback(
    (overrides = {}) => ({
      memberId: members?.[0]?._id || '',
      doctorChoice: '', // doctor _id or 'other'
      doctorName: '',
      doctorEmail: '',
      categories: ['medications', 'allergies', 'chronic_conditions', 'prescriptions'],
      documentIds: [],
      chiefComplaint: '',
      urgency: 'routine',
      validityHours: 48,
      ...overrides,
    }),
    [members]
  );

  const openForm = useCallback(
    (overrides) => {
      setForm(blankForm(overrides));
      setFormError('');
      setShowForm(true);
    },
    [blankForm]
  );

  // Deep links: /doctor-sharing?member=..&doc=..  or  ?doctor=..
  useEffect(() => {
    if (loading || !members?.length) return;
    const member = params.get('member');
    const doc = params.get('doc');
    const doctor = params.get('doctor');
    if (!member && !doc && !doctor) return;
    const overrides = {};
    if (member && members.some((m) => String(m._id) === member)) overrides.memberId = member;
    if (doc) {
      overrides.documentIds = [doc];
      const d = docs.find((x) => x._id === doc);
      if (d) {
        const cat = d.category === 'Prescription' ? 'prescriptions' : 'lab_reports';
        overrides.categories = Array.from(new Set([...blankForm().categories, cat]));
      }
    }
    if (doctor && doctors.some((x) => x._id === doctor)) overrides.doctorChoice = doctor;
    openForm(overrides);
    setParams({}, { replace: true });
  }, [loading, members, params, docs, doctors, openForm, blankForm, setParams]);

  const memberDocs = useMemo(() => {
    if (!form) return [];
    const cats = [];
    if (form.categories.includes('prescriptions')) cats.push('Prescription');
    if (form.categories.includes('lab_reports')) cats.push('Lab Report', 'Scan/X-Ray');
    return docs.filter((d) => String(d.memberId?._id || d.memberId) === String(form.memberId) && cats.includes(d.category));
  }, [docs, form]);

  const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const submit = async (e) => {
    e.preventDefault();
    let doctorName = form.doctorName.trim();
    let doctorEmail = form.doctorEmail.trim();
    if (form.doctorChoice && form.doctorChoice !== 'other') {
      const d = doctors.find((x) => x._id === form.doctorChoice);
      doctorName = d?.name || '';
      doctorEmail = d?.email || '';
    }
    if (!doctorName) {
      setFormError("Choose a doctor or enter the doctor's name.");
      return;
    }
    if (form.categories.length === 0) {
      setFormError('Choose at least one type of information to share.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const res = await api.post('/shares', {
        memberId: form.memberId,
        doctorName,
        doctorEmail,
        permittedCategories: form.categories,
        // Only keep documents still allowed by the chosen categories.
        permittedDocuments: form.documentIds.filter((id) => memberDocs.some((d) => d._id === id)),
        chiefComplaint: form.chiefComplaint,
        urgency: form.urgency,
        validityHours: form.validityHours,
      });
      setShowForm(false);
      if (res.data.doctorHasAccount) {
        showNotice('success', `Request sent to ${doctorName}. They will see it in their CareCircle dashboard.`);
      } else {
        setCreated({ ...res.data.grant, link: shareLink(res.data.grant.accessToken) });
      }
      await load();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not create the share. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const copy = async (grant) => {
    try {
      await navigator.clipboard.writeText(shareLink(grant.accessToken));
      setCopied(grant._id);
      setTimeout(() => setCopied(''), 2500);
    } catch (e) {
      window.prompt('Copy this link:', shareLink(grant.accessToken));
    }
  };

  const revoke = async (grant) => {
    if (!window.confirm(`Stop ${grant.doctorName}'s access to ${grant.memberId?.fullName || 'this record'}? The link will stop working immediately.`))
      return;
    try {
      await api.put(`/shares/${grant._id}/revoke`);
      showNotice('success', `Access for ${grant.doctorName} was revoked.`);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not revoke access.');
    }
  };

  const groups = {
    current: grants.filter((g) => g.status === 'active' || g.status === 'pending'),
    past: grants.filter((g) => !['active', 'pending'].includes(g.status)),
  };
  const hasMembers = members && members.length > 0;

  const GrantCard = ({ g }) => {
    const lastOpen = g.accessLog?.length ? g.accessLog[g.accessLog.length - 1].accessedAt : null;
    const docTitles = (g.permittedDocuments || [])
      .map((id) => docs.find((d) => d._id === String(id?._id || id))?.title)
      .filter(Boolean);
    return (
      <div className="bg-white rounded-3xl p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Stethoscope className="w-4 h-4 text-[#008985]" />
              <h3 className="text-sm font-bold text-slate-900">{g.doctorName}</h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_STYLE[g.status]}`}>{STATUS_LABEL[g.status]}</span>
              {g.urgency === 'urgent' && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">Urgent</span>}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Patient: <strong className="text-slate-700">{g.memberId?.fullName || '—'}</strong>
              {g.doctorEmail ? ` • ${g.doctorEmail}` : ''}
            </p>
          </div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1 shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {g.status === 'active' || g.status === 'pending' ? `Expires ${fmtDateTime(g.expiresAt)}` : `Created ${fmtDateTime(g.createdAt)}`}
          </div>
        </div>

        {g.chiefComplaint && (
          <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl">
            <strong>Reason: </strong>
            {g.chiefComplaint}
          </p>
        )}

        <div className="flex flex-wrap gap-1">
          {(g.permittedCategories || [])
            .filter((c) => c !== 'overview')
            .map((c) => (
              <span key={c} className="px-2 py-0.5 rounded-md bg-[#E6F7F3] text-[#008985] text-[10px] font-bold">
                {CATEGORY_LABELS[c] || c}
              </span>
            ))}
        </div>
        {docTitles.length > 0 && <p className="text-[11px] text-slate-500">Only these documents: {docTitles.join(', ')}</p>}

        {g.status === 'rejected' && (
          <p className="text-xs text-rose-800 bg-rose-50 p-3 rounded-xl">
            <strong>Declined:</strong> {g.rejectionReason || 'No reason given.'}
            {g.referralDoctor && (
              <>
                {' '}
                Suggested doctor: <strong>{g.referralDoctor}</strong>
              </>
            )}
          </p>
        )}

        {g.doctorNotes?.length > 0 && (
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5" /> Doctor's notes
            </span>
            {g.doctorNotes
              .slice()
              .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
              .map((n) => (
                <div key={n._id} className="p-3 rounded-xl border border-[#D5EFEA] bg-[#F0FAF9] text-xs">
                  <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                    <strong className="text-slate-800">{n.doctorName}</strong>
                    <span>{fmtDateTime(n.createdAt)}</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">{n.comment}</p>
                </div>
              ))}
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 flex-wrap">
          {g.status === 'active' && (
            <button
              onClick={() => copy(g)}
              className="px-3 py-1.5 rounded-lg bg-[#013A40] hover:bg-[#024D55] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {copied === g._id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === g._id ? 'Link copied' : 'Copy access link'}
            </button>
          )}
          {(g.status === 'active' || g.status === 'pending') && (
            <button
              onClick={() => revoke(g)}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" /> {g.status === 'pending' ? 'Cancel request' : 'Revoke access'}
            </button>
          )}
          <span className="ml-auto text-[11px] text-slate-500 flex items-center gap-1">
            <Eye className="w-3.5 h-3.5" />
            {lastOpen ? `Opened ${g.accessLog.length}× • last ${fmtDateTime(lastOpen)}` : 'Not opened yet'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-6 bg-[#EDF5F4] min-h-screen">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#008985]">Doctor sharing</span>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Consultations & Access</h1>
          <p className="text-xs text-slate-500 mt-1">
            Share only what a doctor needs, for a limited time. You can revoke access at any moment.
          </p>
        </div>
        <button
          onClick={() => openForm()}
          disabled={!hasMembers}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#013A40] hover:bg-[#024D55] disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Share with a Doctor</span>
        </button>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm ${
            notice.type === 'error' ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {notice.type === 'error' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}
      {loadError && <div className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {created && (
        <div className="bg-white rounded-3xl p-5 shadow-sm border-2 border-[#00A896] space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Access link for {created.doctorName}
          </h2>
          <p className="text-xs text-slate-600">
            Send this private link to the doctor (WhatsApp, SMS or email). Anyone with the link can view the shared information
            until {fmtDateTime(created.expiresAt)}, so send it only to the doctor.
          </p>
          <div className="flex gap-2">
            <input readOnly value={created.link} className={`${inputCls} font-mono`} onFocus={(e) => e.target.select()} />
            <button
              onClick={() => copy(created)}
              className="px-3 rounded-xl bg-[#013A40] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied === created._id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === created._id ? 'Copied' : 'Copy'}
            </button>
          </div>
          <button onClick={() => setCreated(null)} className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer">
            Done
          </button>
        </div>
      )}

      {!hasMembers && !loading && (
        <div className="bg-white rounded-3xl p-8 text-center text-sm text-slate-500 shadow-sm">Add a family member first.</div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Loading…</p>
      ) : (
        hasMembers && (
          <>
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase text-slate-500">Current ({groups.current.length})</h2>
              {groups.current.length === 0 ? (
                <div className="bg-white rounded-3xl p-6 text-center text-xs text-slate-500 shadow-sm">
                  <Share2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  Nothing shared right now.
                </div>
              ) : (
                groups.current.map((g) => <GrantCard key={g._id} g={g} />)
              )}
            </section>
            {groups.past.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase text-slate-500">Past ({groups.past.length})</h2>
                {groups.past.map((g) => (
                  <GrantCard key={g._id} g={g} />
                ))}
              </section>
            )}
          </>
        )
      )}

      {/* New share form */}
      {showForm && form && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Share with a Doctor</h2>
            <form onSubmit={submit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Patient</label>
                  <select
                    className={inputCls}
                    value={form.memberId}
                    onChange={(e) => setForm({ ...form, memberId: e.target.value, documentIds: [] })}
                  >
                    {members.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Doctor</label>
                  <select className={inputCls} value={form.doctorChoice} onChange={(e) => setForm({ ...form, doctorChoice: e.target.value })}>
                    <option value="">Choose…</option>
                    {doctors.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name} – {d.specialization}
                      </option>
                    ))}
                    <option value="other">Another doctor (send a link)</option>
                  </select>
                </div>
              </div>

              {form.doctorChoice === 'other' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Doctor's name</label>
                    <input
                      required
                      maxLength={120}
                      className={inputCls}
                      value={form.doctorName}
                      onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Doctor's email (optional)</label>
                    <input
                      type="email"
                      className={inputCls}
                      value={form.doctorEmail}
                      onChange={(e) => setForm({ ...form, doctorEmail: e.target.value })}
                    />
                  </div>
                </div>
              )}
              {form.doctorChoice && form.doctorChoice !== 'other' && (
                <p className="text-[11px] text-slate-500">
                  This doctor uses CareCircle. They will get the request in their dashboard and can accept or decline it.
                </p>
              )}
              {form.doctorChoice === 'other' && (
                <p className="text-[11px] text-slate-500">You will get a private link to send to this doctor. It works right away.</p>
              )}

              <div>
                <label className={labelCls}>What to share</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {SHAREABLE.map((c) => (
                    <label key={c} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.categories.includes(c)}
                        onChange={() => setForm({ ...form, categories: toggle(form.categories, c) })}
                      />
                      {CATEGORY_LABELS[c]}
                    </label>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Name, age, gender and blood group are always included.</p>
              </div>

              {memberDocs.length > 0 && (
                <div>
                  <label className={labelCls}>Documents (leave all unticked to share every document in the chosen types)</label>
                  <div className="max-h-32 overflow-y-auto space-y-1 p-2 rounded-xl bg-slate-50">
                    {memberDocs.map((d) => (
                      <label key={d._id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.documentIds.includes(d._id)}
                          onChange={() => setForm({ ...form, documentIds: toggle(form.documentIds, d._id) })}
                        />
                        <span className="truncate">
                          {d.title} <span className="text-slate-400">({d.category})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className={labelCls}>Reason / symptoms (optional)</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  className={inputCls}
                  placeholder="What should the doctor look at?"
                  value={form.chiefComplaint}
                  onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Urgency</label>
                  <select className={inputCls} value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                    <option value="routine">Routine</option>
                    <option value="follow_up">Follow-up</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Access lasts</label>
                  <select
                    className={inputCls}
                    value={form.validityHours}
                    onChange={(e) => setForm({ ...form, validityHours: Number(e.target.value) })}
                  >
                    {VALIDITY.map(([h, label]) => (
                      <option key={h} value={h}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {form.urgency === 'urgent' && (
                <p className="text-[11px] text-rose-700 font-semibold">For a medical emergency, call 112. Do not wait for a reply here.</p>
              )}

              {formError && <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-800 text-xs font-semibold">{formError}</div>}

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 text-xs font-bold bg-[#013A40] hover:bg-[#024D55] disabled:opacity-60 text-white rounded-xl shadow-sm cursor-pointer"
                >
                  {saving ? 'Sharing…' : 'Share'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
