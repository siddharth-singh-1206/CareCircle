import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import {
  Stethoscope,
  Lock,
  Pill,
  AlertTriangle,
  Activity,
  FileText,
  Clock,
  ExternalLink,
  Droplet,
  HeartPulse,
  Printer,
  Send,
  Syringe,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

const ageOf = (dob) => {
  if (!dob) return null;
  const b = new Date(dob);
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a -= 1;
  return a;
};

const vitalSummary = (v) => {
  const d = v.vitalData || {};
  const parts = [];
  if (d.systolicBP && d.diastolicBP) parts.push(`BP ${d.systolicBP}/${d.diastolicBP} mmHg`);
  if (d.sugarLevel) parts.push(`Sugar ${d.sugarLevel} mg/dL`);
  if (d.pulseRate) parts.push(`Pulse ${d.pulseRate} bpm`);
  if (d.spO2) parts.push(`SpO₂ ${d.spO2}%`);
  if (d.weightKg) parts.push(`Weight ${d.weightKg} kg`);
  return parts.join(' • ');
};

const Card = ({ icon: Icon, title, children }) => (
  <section className="bg-white rounded-3xl p-5 shadow-sm space-y-3 break-inside-avoid">
    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
      <Icon className="w-4 h-4 text-[#008985]" /> {title}
    </h2>
    {children}
  </section>
);
const Empty = ({ children }) => <p className="text-xs text-slate-400">{children}</p>;

export default function DoctorPortal() {
  const { token } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [noteMsg, setNoteMsg] = useState(null);
  const [savingNote, setSavingNote] = useState(false);
  const [docError, setDocError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`/api/shares/doctor/${encodeURIComponent(token)}`);
      setData(res.data.data);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Could not reach CareCircle. Check your internet connection and reload the page.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const openDocument = async (doc) => {
    setDocError('');
    // Open the tab synchronously so popup blockers allow it.
    const win = window.open('', '_blank');
    try {
      const res = await axios.get(`/api/shares/doctor/${encodeURIComponent(token)}/documents/${doc._id}/file`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      if (win) win.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      if (win) win.close();
      let message = 'Could not open this document.';
      try {
        const text = await err.response?.data?.text?.();
        message = JSON.parse(text).message || message;
      } catch (e) {
        /* keep default message */
      }
      setDocError(message);
    }
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    setSavingNote(true);
    setNoteMsg(null);
    try {
      await api.post(`/shares/${data.grantInfo.id}/comment`, { comment: note.trim() });
      setNote('');
      setNoteMsg({ type: 'success', text: 'Note sent to the family.' });
      await load();
    } catch (err) {
      setNoteMsg({ type: 'error', text: err.response?.data?.message || 'Could not save the note.' });
    } finally {
      setSavingNote(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-[#EDF5F4] flex items-center justify-center text-xs text-slate-500">Loading health record…</div>;
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#EDF5F4] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-sm space-y-3">
          <Lock className="w-10 h-10 text-slate-400 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">This link can't be opened</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <p className="text-xs text-slate-400">Ask the family to share the record with you again.</p>
        </div>
      </div>
    );
  }

  const { grantInfo, patient, categories } = data;
  const permitted = grantInfo.permittedCategories || [];
  const age = ageOf(patient.dateOfBirth);
  const isDoctor = user?.role === 'doctor';
  const hasDocs = permitted.includes('prescriptions') || permitted.includes('lab_reports');
  const notes = (grantInfo.doctorNotes || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <div className="min-h-screen bg-[#EDF5F4] py-8 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="bg-white rounded-3xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E6F7F3] flex items-center justify-center shrink-0">
              <Stethoscope className="w-6 h-6 text-[#008985]" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#008985]">Shared health record • read only</span>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">{patient.fullName}</h1>
              <p className="text-xs text-slate-500">
                Shared with <strong className="text-slate-800">{grantInfo.doctorName}</strong> by {grantInfo.grantedBy}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0 print:hidden">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#008985]" /> Print
            </button>
            <div className="text-right bg-slate-50 p-3 rounded-2xl">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Access until</span>
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mt-0.5">
                <Clock className="w-3.5 h-3.5 text-[#008985]" />
                {fmtDateTime(grantInfo.expiresAt)}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Blood group</span>
            <div className="text-lg font-black text-rose-600 flex items-center gap-1 mt-0.5">
              <Droplet className="w-4 h-4" />
              {patient.bloodGroup || 'Unknown'}
            </div>
          </div>
          <div className="bg-white p-4 rounded-2xl shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Age & gender</span>
            <div className="text-sm font-bold text-slate-800 mt-1">
              {[age !== null ? `${age} yrs` : null, patient.gender].filter(Boolean).join(' • ') || '—'}
            </div>
          </div>
          <div className="bg-white p-4 rounded-2xl shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Primary doctor</span>
            <div className="text-xs font-bold text-slate-800 mt-1 truncate">{patient.primaryDoctor?.name || '—'}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl shadow-sm">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Emergency contact</span>
            <div className="text-xs font-bold text-slate-800 mt-1 truncate">
              {patient.emergencyContact?.name ? (
                <>
                  {patient.emergencyContact.name}
                  {patient.emergencyContact.phone && (
                    <a href={`tel:${patient.emergencyContact.phone}`} className="block text-[#008985]">
                      {patient.emergencyContact.phone}
                    </a>
                  )}
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        {grantInfo.chiefComplaint && (
          <div className={`p-4 rounded-2xl text-xs shadow-sm ${grantInfo.urgency === 'urgent' ? 'bg-rose-50 text-rose-900' : 'bg-white text-slate-700'}`}>
            <strong>{grantInfo.urgency === 'urgent' ? 'Urgent — reason for sharing: ' : 'Reason for sharing: '}</strong>
            {grantInfo.chiefComplaint}
          </div>
        )}

        {permitted.includes('allergies') && (
          <Card icon={AlertTriangle} title="Allergies">
            {categories.allergies?.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {categories.allergies.map((a) => (
                  <div key={a._id} className="p-3 rounded-xl bg-rose-50">
                    <div className="flex justify-between text-xs font-bold text-rose-900">
                      <span>{a.title}</span>
                      <span className="text-[10px] uppercase">{a.severity}</span>
                    </div>
                    {a.notes && <p className="text-[11px] text-slate-600 mt-1">{a.notes}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No allergies recorded.</Empty>
            )}
          </Card>
        )}

        {permitted.includes('medications') && (
          <Card icon={Pill} title="Current medicines">
            {categories.medications?.length ? (
              <div className="divide-y divide-slate-100">
                {categories.medications.map((m) => (
                  <div key={m._id} className="py-2 text-xs flex flex-col sm:flex-row sm:justify-between gap-1">
                    <div>
                      <strong className="text-slate-900">{m.medicineName}</strong> {m.dosage}
                      {m.purpose && <span className="text-slate-500"> — {m.purpose}</span>}
                    </div>
                    <div className="text-slate-500">
                      {m.frequency}
                      {m.timingSlots?.length ? ` • ${m.timingSlots.map((t) => t.slot).join(', ')}` : ''}
                      {m.foodRelation && m.foodRelation !== 'Anytime' ? ` • ${m.foodRelation}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No active medicines recorded.</Empty>
            )}
          </Card>
        )}

        {permitted.includes('chronic_conditions') && (
          <Card icon={HeartPulse} title="Chronic conditions">
            {categories.chronic_conditions?.length ? (
              <ul className="space-y-1.5 text-xs">
                {categories.chronic_conditions.map((c) => (
                  <li key={c._id}>
                    <strong className="text-slate-900">{c.title}</strong>
                    {c.diagnosedDate && <span className="text-slate-500"> • since {fmtDate(c.diagnosedDate)}</span>}
                    {c.notes && <span className="text-slate-600"> — {c.notes}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No chronic conditions recorded.</Empty>
            )}
          </Card>
        )}

        {permitted.includes('vitals') && (
          <Card icon={Activity} title="Recent vitals">
            {categories.vitals?.length ? (
              <ul className="space-y-1.5 text-xs">
                {categories.vitals.map((v) => (
                  <li key={v._id} className="flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-slate-800 font-semibold">{vitalSummary(v) || v.title}</span>
                    <span className="text-slate-500">{fmtDateTime(v.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No vitals recorded.</Empty>
            )}
          </Card>
        )}

        {permitted.includes('vaccinations') && (
          <Card icon={Syringe} title="Vaccinations">
            {categories.vaccinations?.length ? (
              <ul className="space-y-1.5 text-xs">
                {categories.vaccinations.map((v) => (
                  <li key={v._id}>
                    <strong className="text-slate-900">{v.title}</strong>
                    {v.diagnosedDate && <span className="text-slate-500"> • {fmtDate(v.diagnosedDate)}</span>}
                    {v.vaccineData?.nextDueDate && <span className="text-slate-500"> • next due {fmtDate(v.vaccineData.nextDueDate)}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No vaccinations recorded.</Empty>
            )}
          </Card>
        )}

        {hasDocs && (
          <Card icon={FileText} title="Documents">
            {docError && <p className="text-xs text-rose-700 font-semibold">{docError}</p>}
            {categories.documents?.length ? (
              <div className="divide-y divide-slate-100">
                {categories.documents.map((d) => (
                  <div key={d._id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{d.title}</div>
                      <div className="text-slate-500">
                        {[d.category, d.doctorOrLab, fmtDate(d.recordDate)].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                    <button
                      onClick={() => openDocument(d)}
                      className="px-3 py-1.5 rounded-lg bg-[#013A40] hover:bg-[#024D55] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 print:hidden"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No documents shared.</Empty>
            )}
          </Card>
        )}

        <Card icon={MessageSquare} title="Doctor's notes for the family">
          {notes.length ? (
            <div className="space-y-2">
              {notes.map((n) => (
                <div key={n._id} className="p-3 rounded-xl border border-[#D5EFEA] bg-[#F0FAF9] text-xs">
                  <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                    <strong className="text-slate-800">{n.doctorName}</strong>
                    <span>{fmtDateTime(n.createdAt)}</span>
                  </div>
                  <p className="text-slate-700 whitespace-pre-line">{n.comment}</p>
                </div>
              ))}
            </div>
          ) : (
            <Empty>No notes yet.</Empty>
          )}
          {isDoctor ? (
            <div className="space-y-2 print:hidden">
              <textarea
                rows={3}
                maxLength={4000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Advice or note for the family…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-[#008985]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${noteMsg?.type === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>{noteMsg?.text}</span>
                <button
                  onClick={saveNote}
                  disabled={savingNote || !note.trim()}
                  className="px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008985] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> {savingNote ? 'Sending…' : 'Send note'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 print:hidden">
              Doctors with a CareCircle account can sign in to leave notes for the family.
            </p>
          )}
        </Card>

        <p className="text-[10px] text-slate-400 text-center">
          Information entered by the family. Every time this link is opened, the family can see it.
        </p>
      </div>
    </div>
  );
}
