import React, { useCallback, useEffect, useState } from 'react';
import {
  Stethoscope,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Send,
  RefreshCw,
  Phone,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { CATEGORY_LABELS } from './DoctorSharing';
import Skeleton from '../components/Skeleton';
import useModal from '../hooks/useModal';
import { fmtDateTime } from '../utils/format';
import usePageTitle from '../hooks/usePageTitle';
import MemberAvatar, { initialsOf } from '../components/MemberAvatar';


const ageOf = (dob) => {
  if (!dob) return null;
  const b = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a -= 1;
  return a;
};

const isExpired = (r) => new Date(r.expiresAt) < new Date();

const TABS = [
  ['pending', 'New requests'],
  ['active', 'My patients'],
  ['rejected', 'Declined'],
];

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all';

export default function DoctorDashboard() {
  usePageTitle('Patient requests');
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('pending');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState('');
  const [declining, setDeclining] = useState(null); // request being declined
  const [declineReason, setDeclineReason] = useState('');
  const [referral, setReferral] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  useModal(Boolean(declining), () => setDeclining(null));

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const load = useCallback(async () => {
    try {
      const res = await api.get('/shares/doctor/all-requests');
      setRequests(res.data.requests || []);
      window.dispatchEvent(new Event('carecircle:shares-changed'));
      setLoadError('');
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load requests. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (r, action, extra = {}) => {
    setBusy(r._id);
    try {
      await api.put(`/shares/${r._id}/respond`, { action, ...extra });
      showNotice('success', action === 'accept' ? `Accepted. ${r.memberId?.fullName || 'The patient'} is now in My patients.` : 'Request declined. The family has been told.');
      setDeclining(null);
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not update the request.');
    } finally {
      setBusy('');
    }
  };

  const addNote = async (r) => {
    const text = (noteDrafts[r._id] || '').trim();
    if (!text) return;
    setBusy(r._id);
    try {
      await api.post(`/shares/${r._id}/comment`, { comment: text });
      setNoteDrafts((d) => ({ ...d, [r._id]: '' }));
      showNotice('success', 'Note sent to the family.');
      await load();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not save the note.');
    } finally {
      setBusy('');
    }
  };

  const visible = requests.filter((r) => {
    if (tab === 'pending') return r.status === 'pending' && !isExpired(r);
    if (tab === 'active') return r.status === 'active';
    return r.status === 'rejected';
  });
  const counts = {
    pending: requests.filter((r) => r.status === 'pending' && !isExpired(r)).length,
    active: requests.filter((r) => r.status === 'active').length,
    rejected: requests.filter((r) => r.status === 'rejected').length,
  };

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 rounded-full bg-brand-700 text-white flex items-center justify-center text-base font-bold shrink-0" aria-hidden="true">
            {initialsOf(user?.name || 'Doctor')}
          </span>
          <div>
          <p className="text-base text-slate-600">Patient requests</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{user?.name || 'Doctor'}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {[user?.specialization, user?.hospital].filter(Boolean).join(' • ') || 'Records families have shared with you.'}
          </p>
          </div>
        </div>
        <button
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold cursor-pointer border border-line"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 left-5 sm:left-auto sm:max-w-sm z-[55] px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-pop border ${
            notice.type === 'error' ? 'bg-red-50 text-red-900 border-red-200' : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          {notice.type === 'error' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{notice.text}</span>
        </div>
      )}
      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`shrink-0 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer border ${
              tab === key ? 'bg-brand-900 border-brand-900 text-white' : 'bg-white border-line text-slate-700 hover:border-brand-300'
            }`}
          >
            {label} ({counts[key]})
          </button>
        ))}
      </div>

      {loading ? (
        <Skeleton rows={3} />
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-line space-y-1">
          <Stethoscope className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-base font-semibold text-slate-900">
            {tab === 'pending' ? 'No new requests' : tab === 'active' ? 'No active patients' : 'Nothing declined'}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {tab === 'pending'
              ? 'When a family shares a record with you, it appears here for you to accept or decline.'
              : tab === 'active'
              ? 'Records you accept stay here until the family stops sharing or the access expires.'
              : 'Requests you decline are kept here with the reason you gave.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((r) => {
            const m = r.memberId || {};
            const age = ageOf(m.dateOfBirth);
            const expired = isExpired(r);
            return (
              <div key={r._id} className={`rounded-2xl p-5 sm:p-6 space-y-3 border border-line ${expired ? 'bg-white/60' : 'bg-white'}`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <MemberAvatar member={m} name={m.fullName || 'Patient'} size="md" />
                    <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-semibold text-slate-900">{m.fullName || 'Patient'}</h3>
                      <span className="text-sm text-slate-600">
                        {[age !== null ? `${age} yrs` : null, m.gender, m.bloodGroup && m.bloodGroup !== 'Unknown' ? m.bloodGroup : null]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                      {r.urgency === 'urgent' && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">Urgent</span>}
                      {r.urgency === 'follow_up' && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">Follow-up</span>}
                      {expired && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">Expired</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Shared by {r.grantedBy?.name || 'family'}</span>
                      {r.grantedBy?.phone && (
                        <a href={`tel:${r.grantedBy.phone}`} className="flex items-center gap-1 text-brand-600 font-semibold">
                          <Phone className="w-3 h-3" /> {r.grantedBy.phone}
                        </a>
                      )}
                      {r.grantedBy?.email && (
                        <a href={`mailto:${r.grantedBy.email}`} className="flex items-center gap-1 text-brand-600 font-semibold">
                          <Mail className="w-3 h-3" /> {r.grantedBy.email}
                        </a>
                      )}
                    </p>
                    </div>
                  </div>
                  <div className="text-sm text-slate-600 flex items-center gap-1 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    {r.status === 'rejected' ? `Received ${fmtDateTime(r.createdAt)}` : `${expired ? 'Expired' : 'Access until'} ${fmtDateTime(r.expiresAt)}`}
                  </div>
                </div>

                {r.chiefComplaint && (
                  <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-xl">
                    <strong>Reason: </strong>
                    {r.chiefComplaint}
                  </p>
                )}

                <div className="flex flex-wrap gap-1">
                  {(r.permittedCategories || [])
                    .filter((c) => c !== 'overview')
                    .map((c) => (
                      <span key={c} className="px-2 py-0.5 rounded-lg bg-canvas border border-line text-slate-700 text-xs font-semibold">
                        {CATEGORY_LABELS[c] || c}
                      </span>
                    ))}
                </div>
                {r.permittedDocuments?.length > 0 && (
                  <p className="text-xs text-slate-500">Documents: {r.permittedDocuments.map((d) => d.title).join(', ')}</p>
                )}

                {r.status === 'rejected' && (
                  <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl">
                    You declined: {r.rejectionReason || '—'}
                    {r.referralDoctor ? ` • Referred to ${r.referralDoctor}` : ''}
                  </p>
                )}

                {r.status === 'active' && r.doctorNotes?.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-500">Your notes</span>
                    {r.doctorNotes
                      .slice()
                      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                      .map((n) => (
                        <div key={n._id} className="p-3 rounded-xl border border-brand-100 bg-brand-50 text-sm">
                          <div className="text-xs text-slate-500 mb-1">{fmtDateTime(n.createdAt)}</div>
                          <p className="text-slate-700 whitespace-pre-line">{n.comment}</p>
                        </div>
                      ))}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 flex-wrap">
                  {r.status === 'pending' && !expired && (
                    <>
                      <button
                        disabled={busy === r._id}
                        onClick={() => respond(r, 'accept')}
                        className="px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        disabled={busy === r._id}
                        onClick={() => {
                          setDeclining(r);
                          setDeclineReason('');
                          setReferral('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Decline
                      </button>
                    </>
                  )}
                  {r.status === 'active' && !expired && (
                    <a
                      href={`/doctor-access/${r.accessToken}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-brand-900 hover:bg-brand-800 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open health record
                    </a>
                  )}
                </div>

                {r.status === 'active' && !expired && (
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      maxLength={4000}
                      placeholder="Advice or note for the family…"
                      className={inputCls}
                      value={noteDrafts[r._id] || ''}
                      onChange={(e) => setNoteDrafts((d) => ({ ...d, [r._id]: e.target.value }))}
                    />
                    <button
                      disabled={busy === r._id || !(noteDrafts[r._id] || '').trim()}
                      onClick={() => addNote(r)}
                      className="px-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {declining && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              respond(declining, 'reject', { rejectionReason: declineReason.trim(), referralDoctor: referral.trim() });
            }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-pop space-y-4"
          >
            <h2 className="text-xl font-semibold text-slate-900">Decline request</h2>
            <p className="text-sm text-slate-500">The family will see your reason so they can find the right doctor.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason</label>
              <textarea
                required
                rows={3}
                maxLength={500}
                className={inputCls}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="e.g. Outside my speciality"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Suggest another doctor (optional)</label>
              <input maxLength={200} className={inputCls} value={referral} onChange={(e) => setReferral(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeclining(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy === declining._id}
                className="px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl cursor-pointer"
              >
                Decline
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
