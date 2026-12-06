import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  Search,
  Printer,
  AlertTriangle,
  Activity,
  Plus,
  User,
  CheckCircle2,
  Stethoscope,
  Pill,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import MemberHealthModal from '../components/MemberHealthModal';
import SeverityLabel from '../components/SeverityLabel';
import { useDialog } from '../components/Dialog';
import useModal from '../hooks/useModal';
import usePageTitle from '../hooks/usePageTitle';
import MemberAvatar, { memberTone } from '../components/MemberAvatar';

const SEVERITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
// Red is reserved for Critical allergies; everything else stays neutral.
const SEVERITY_STYLE = {
  Critical: { box: 'bg-red-50 text-red-900 border border-red-300' },
  High: { box: 'bg-white text-slate-900 border border-red-200' },
  Medium: { box: 'bg-white text-slate-800 border border-line' },
  Low: { box: 'bg-white text-slate-800 border border-line' },
};

const RELATIONS = ['Self', 'Spouse', 'Father', 'Mother', 'Grandfather', 'Grandmother', 'Son', 'Daughter', 'Child', 'Brother', 'Sister', 'Other'];
const BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const EMPTY_FORM = {
  fullName: '',
  relation: 'Child',
  dateOfBirth: '',
  gender: 'Male',
  bloodGroup: 'Unknown',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactRelation: '',
  primaryDoctorName: '',
  primaryDoctorPhone: '',
  hospital: '',
  isEmergencyEnabled: true,
};

export const getAgeYears = (dob) => {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
};

export const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

const inputCls =
  'w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all';
const labelCls = 'block text-sm font-semibold text-slate-700 mb-1.5';

export default function FamilyMembers() {
  usePageTitle('Family members');
  const dialog = useDialog();
  const { members, refreshMembers } = useAuth();
  const [searchFilter, setSearchFilter] = useState('');
  const [tabFilter, setTabFilter] = useState('All');
  const [showModal, setShowModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [selectedDossierMember, setSelectedDossierMember] = useState(null);
  const [notice, setNotice] = useState(null); // { type: 'success' | 'error', text }
  const [formData, setFormData] = useState(EMPTY_FORM);

  // Real health data, grouped by member id
  const [records, setRecords] = useState([]);
  const [medications, setMedications] = useState([]);
  const [grants, setGrants] = useState([]);
  const [summaryError, setSummaryError] = useState('');
  useModal(showModal, () => setShowModal(false));

  const showNotice = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadSummaries = useCallback(async () => {
    try {
      const [rec, med, sh] = await Promise.all([
        api.get('/records'),
        api.get('/medications', { params: { activeOnly: 'true' } }),
        api.get('/shares'),
      ]);
      setRecords(rec.data.records || []);
      setMedications(med.data.medications || []);
      setGrants(sh.data.grants || []);
      setSummaryError('');
    } catch (err) {
      setSummaryError('Some health details could not be loaded. Refresh the page to try again.');
    }
  }, []);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries, members]);

  const summaryByMember = useMemo(() => {
    const map = {};
    const ensure = (id) => {
      const key = String(id?._id || id);
      if (!map[key]) map[key] = { allergies: [], latestVital: null, activeMeds: 0, latestNote: null };
      return map[key];
    };
    records.forEach((r) => {
      const s = ensure(r.memberId);
      if (r.type === 'allergy') s.allergies.push(r);
      if (r.type === 'vital' && (!s.latestVital || new Date(r.createdAt) > new Date(s.latestVital.createdAt))) {
        s.latestVital = r;
      }
    });
    Object.values(map).forEach((s) =>
      s.allergies.sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9))
    );
    medications.forEach((m) => {
      ensure(m.memberId).activeMeds += 1;
    });
    grants.forEach((g) => {
      (g.doctorNotes || []).forEach((n) => {
        const s = ensure(g.memberId);
        if (!s.latestNote || new Date(n.createdAt) > new Date(s.latestNote.createdAt)) s.latestNote = n;
      });
    });
    return map;
  }, [records, medications, grants]);

  const openAddModal = () => {
    setEditingMember(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (member) => {
    setEditingMember(member);
    setFormData({
      fullName: member.fullName || '',
      relation: member.relation || 'Other',
      dateOfBirth: member.dateOfBirth ? String(member.dateOfBirth).slice(0, 10) : '',
      gender: member.gender || 'Male',
      bloodGroup: member.bloodGroup || 'Unknown',
      emergencyContactName: member.emergencyContact?.name || '',
      emergencyContactPhone: member.emergencyContact?.phone || '',
      emergencyContactRelation: member.emergencyContact?.relation || '',
      primaryDoctorName: member.primaryDoctor?.name || '',
      primaryDoctorPhone: member.primaryDoctor?.phone || '',
      hospital: member.primaryDoctor?.hospital || '',
      isEmergencyEnabled: member.isEmergencyEnabled !== false,
    });
    setFormError('');
    setShowModal(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    // Only what the user typed: no invented contacts, doctors or dates.
    const payload = {
      fullName: formData.fullName.trim(),
      relation: formData.relation,
      dateOfBirth: formData.dateOfBirth || null,
      gender: formData.gender,
      bloodGroup: formData.bloodGroup,
      emergencyContact: {
        name: formData.emergencyContactName.trim(),
        phone: formData.emergencyContactPhone.trim(),
        relation: formData.emergencyContactRelation.trim(),
      },
      primaryDoctor: {
        name: formData.primaryDoctorName.trim(),
        phone: formData.primaryDoctorPhone.trim(),
        hospital: formData.hospital.trim(),
      },
      isEmergencyEnabled: formData.isEmergencyEnabled,
    };
    try {
      if (editingMember) {
        await api.put(`/members/${editingMember._id}`, payload);
        showNotice('success', `${payload.fullName}'s profile was updated.`);
      } else {
        await api.post('/members', payload);
        showNotice('success', `${payload.fullName} was added to your family.`);
      }
      setShowModal(false);
      if (refreshMembers) await refreshMembers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMember = async (member) => {
    const ok = await dialog.confirm({
      title: `Remove ${member.fullName}?`,
      body: 'Their medicines, health records and documents will be permanently deleted.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/members/${member._id}`);
      showNotice('success', `${member.fullName} was removed.`);
      if (refreshMembers) await refreshMembers();
    } catch (err) {
      showNotice('error', err.response?.data?.message || `Could not remove ${member.fullName}. Please try again.`);
    }
  };

  const filteredMembers = (members || []).filter((m) => {
    const q = searchFilter.toLowerCase();
    const matches =
      (m.fullName || '').toLowerCase().includes(q) || (m.relation || '').toLowerCase().includes(q);
    if (!matches) return false;
    const age = getAgeYears(m.dateOfBirth);
    if (tabFilter === 'Adults') return age === null || age >= 18;
    if (tabFilter === 'Children') return age !== null && age < 18;
    return true;
  });

  const setField = (field) => (e) =>
    setFormData({ ...formData, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Family members</h1>
        <p className="text-base text-slate-600 mt-1">Everyone you care for, with their allergies, medicines and latest readings.</p>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-24 lg:bottom-5 right-5 left-5 sm:left-auto sm:max-w-sm z-[55] px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 shadow-pop border ${
            notice.type === 'error' ? 'bg-red-50 text-red-900 border-red-200' : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          {notice.type === 'error' ? (
            <XCircle className="w-4 h-4 text-red-700 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {summaryError && (
        <div className="bg-amber-50 text-amber-800 px-4 py-2.5 rounded-xl text-sm font-semibold">{summaryError}</div>
      )}

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search family members by name or relation..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white text-sm font-medium text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 transition-all border border-line"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-line">
            {['All', 'Adults', 'Children'].map((tab) => (
              <button
                key={tab}
                onClick={() => setTabFilter(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                  tabFilter === tab ? 'bg-brand-900 text-white' : 'text-slate-600 hover:text-brand-900 hover:bg-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-semibold transition-colors cursor-pointer border border-line"
          >
            <Printer className="w-3.5 h-3.5 text-brand-600" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Member cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5">
        {filteredMembers.map((member) => {
          const s = summaryByMember[String(member._id)] || { allergies: [], latestVital: null, activeMeds: 0, latestNote: null };
          const topAllergy = s.allergies[0];
          const style = topAllergy ? SEVERITY_STYLE[topAllergy.severity] || SEVERITY_STYLE.Low : null;
          const age = getAgeYears(member.dateOfBirth);
          const v = s.latestVital?.vitalData || {};
          const vitalText =
            v.systolicBP && v.diastolicBP
              ? `${v.systolicBP}/${v.diastolicBP} mmHg`
              : v.sugarLevel
              ? `Sugar ${v.sugarLevel} mg/dL`
              : v.pulseRate
              ? `Pulse ${v.pulseRate} bpm`
              : null;

          return (
            <div
              key={member._id}
              className={`bg-white rounded-2xl p-6 flex flex-col justify-between relative border border-line border-t-4 ${memberTone(member).bar} hover:shadow-pop transition-shadow`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3.5">
                    <MemberAvatar member={member} size="lg" />

                    <div>
                      <h3 className="text-base font-semibold text-slate-900 tracking-tight leading-snug">{member.fullName}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-lg bg-brand-50 text-brand-700 text-sm font-semibold">
                          {member.relation}
                        </span>
                        {age !== null && <span className="text-sm text-slate-600">{age} yrs</span>}
                        {member.bloodGroup && member.bloodGroup !== 'Unknown' && (
                          <span className="text-sm text-slate-600">• Blood {member.bloodGroup}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(member)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold text-slate-700 hover:text-brand-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMember(member)}
                      className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Remove member"
                      aria-label={`Remove ${member.fullName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Allergy banner: only recorded allergies */}
                {topAllergy ? (
                  <div className={`px-3 py-2 rounded-xl flex items-center justify-between text-sm font-semibold ${style.box}`}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${topAllergy.severity === 'Critical' || topAllergy.severity === 'High' ? 'text-red-700' : 'text-slate-500'}`} />
                      <span className="truncate">
                        Allergy: {topAllergy.title}
                        {s.allergies.length > 1 ? ` +${s.allergies.length - 1} more` : ''}
                      </span>
                    </div>
                    <SeverityLabel severity={topAllergy.severity} />
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-xl flex items-center gap-1.5 text-sm font-medium bg-slate-50 text-slate-500">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>No allergies recorded</span>
                  </div>
                )}

                <div className="p-3.5 rounded-xl border border-line space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                      <Stethoscope className="w-3.5 h-3.5 text-brand-600" />
                      <span>Primary doctor:</span>
                    </span>
                    <span className="font-semibold text-slate-800 truncate">
                      {member.primaryDoctor?.name || <span className="text-slate-500 font-medium">Not added</span>}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-brand-600" />
                      <span>Latest vitals:</span>
                    </span>
                    <span className="font-semibold text-slate-700">
                      {vitalText || <span className="text-slate-500 font-medium">None recorded</span>}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-brand-600" />
                      <span>Active medicines:</span>
                    </span>
                    <span className="font-semibold text-slate-700">{s.activeMeds}</span>
                  </div>
                </div>

                {/* Real doctor notes only */}
                <div className="p-3.5 rounded-2xl bg-brand-50/40 border border-brand-500/20 space-y-1.5 text-sm">
                  <span className="text-xs font-semibold text-brand-900 flex items-center gap-1">
                    <Stethoscope className="w-3.5 h-3.5 text-brand-500" />
                    <span>Latest doctor note</span>
                  </span>
                  {s.latestNote ? (
                    <>
                      <p className="text-xs text-slate-700 font-medium leading-relaxed italic">"{s.latestNote.comment}"</p>
                      <span className="text-xs text-slate-500">
                        {s.latestNote.doctorName} • {new Date(s.latestNote.createdAt).toLocaleDateString()}
                      </span>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">No doctor notes yet.</p>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedDossierMember(member)}
                  className="w-full py-2.5 bg-white border border-line hover:border-brand-300 hover:bg-brand-50 text-brand-800 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <User className="w-4 h-4" />
                  <span>View profile</span>
                </button>
              </div>
            </div>
          );
        })}

        {/* Add member tile */}
        <button
          type="button"
          onClick={openAddModal}
          className="border-2 border-dashed border-slate-200 hover:border-brand-600 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer bg-white/60 hover:bg-white hover:border-brand-300 transition-all min-h-[300px] space-y-4 group"
        >
          <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center group-hover:scale-105 transition-transform border border-line">
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-800">Add a family member</h3>
            <p className="text-sm text-slate-500 max-w-xs leading-relaxed">
              Add a spouse, child or parent to manage their health records
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-brand-900 group-hover:bg-brand-800 text-white rounded-xl text-sm font-semibold transition-colors">
            <User className="w-3.5 h-3.5" />
            <span>Add member</span>
          </span>
        </button>
      </div>

      {/* Add / Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-pop max-h-[90vh] overflow-y-auto space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">
              {editingMember ? `Edit ${editingMember.fullName}` : 'Add family member'}
            </h2>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className={labelCls}>Full name</label>
                <input type="text" required maxLength={100} className={inputCls} value={formData.fullName} onChange={setField('fullName')} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Relation</label>
                  <select className={inputCls} value={formData.relation} onChange={setField('relation')}>
                    {[...new Set([...RELATIONS, formData.relation])].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Blood group</label>
                  <select className={inputCls} value={formData.bloodGroup} onChange={setField('bloodGroup')}>
                    {BLOOD_GROUPS.map((b) => (
                      <option key={b} value={b}>
                        {b === 'Unknown' ? "Don't know" : b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Date of birth</label>
                  <input
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    className={inputCls}
                    value={formData.dateOfBirth}
                    onChange={setField('dateOfBirth')}
                  />
                </div>
                <div>
                  <label className={labelCls}>Gender</label>
                  <select className={inputCls} value={formData.gender} onChange={setField('gender')}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <fieldset className="space-y-3 pt-4 border-t border-line">
                <legend className="text-base font-semibold text-slate-900 pt-4 mb-1">Emergency contact</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Name</label>
                    <input type="text" className={inputCls} value={formData.emergencyContactName} onChange={setField('emergencyContactName')} />
                  </div>
                  <div>
                    <label className={labelCls}>Relation</label>
                    <input type="text" className={inputCls} value={formData.emergencyContactRelation} onChange={setField('emergencyContactRelation')} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Phone</label>
                  <input
                    type="tel"
                    pattern="[0-9+\(\)\-\s]{6,20}"
                    title="Phone number: digits, spaces, +, -, ( )"
                    className={inputCls}
                    value={formData.emergencyContactPhone}
                    onChange={setField('emergencyContactPhone')}
                  />
                </div>
              </fieldset>

              <fieldset className="space-y-3 pt-4 border-t border-line">
                <legend className="text-base font-semibold text-slate-900 pt-4 mb-1">Primary doctor <span className="font-normal text-slate-500">(optional)</span></legend>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Doctor name</label>
                    <input type="text" className={inputCls} value={formData.primaryDoctorName} onChange={setField('primaryDoctorName')} />
                  </div>
                  <div>
                    <label className={labelCls}>Doctor phone</label>
                    <input
                      type="tel"
                      pattern="[0-9+\(\)\-\s]{6,20}"
                      title="Phone number: digits, spaces, +, -, ( )"
                      className={inputCls}
                      value={formData.primaryDoctorPhone}
                      onChange={setField('primaryDoctorPhone')}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Hospital / clinic</label>
                  <input type="text" className={inputCls} value={formData.hospital} onChange={setField('hospital')} />
                </div>
              </fieldset>

              <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={formData.isEmergencyEnabled}
                  onChange={setField('isEmergencyEnabled')}
                />
                <span>
                  <strong>Public emergency profile.</strong> Anyone who scans this member's emergency QR code can see their
                  blood group, allergies, conditions, medicines and emergency contact.
                </span>
              </label>

              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 text-rose-800 text-sm font-semibold">{formError}</div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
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
                  className="px-5 py-2.5 text-sm font-semibold bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white rounded-xl cursor-pointer transition-colors"
                >
                  {saving ? 'Saving…' : editingMember ? 'Save changes' : 'Save profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MemberHealthModal
        isOpen={Boolean(selectedDossierMember)}
        onClose={() => setSelectedDossierMember(null)}
        member={selectedDossierMember}
        onChanged={loadSummaries}
      />
    </div>
  );
}
