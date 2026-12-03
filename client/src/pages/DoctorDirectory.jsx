import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Stethoscope, Building2, BadgeCheck, Share2 } from 'lucide-react';
import api from '../services/api';
import { getInitials } from './FamilyMembers';

// Lists doctors who have registered on CareCircle. Registration details are
// self-declared by the doctor and are shown as such (not "verified").
export default function DoctorDirectory() {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('All');

  useEffect(() => {
    api
      .get('/auth/doctors')
      .then((res) => setDoctors(res.data.doctors || []))
      .catch((err) => setLoadError(err.response?.data?.message || 'Could not load doctors. Check your connection and refresh.'))
      .finally(() => setLoading(false));
  }, []);

  const specialties = useMemo(
    () => ['All', ...Array.from(new Set(doctors.map((d) => d.specialization).filter(Boolean))).sort()],
    [doctors]
  );

  const visible = doctors.filter((d) => {
    if (specialty !== 'All' && d.specialization !== specialty) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [d.name, d.specialization, d.hospital].some((v) => (v || '').toLowerCase().includes(q));
  });

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#008985]">Find doctors</span>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Doctors on CareCircle</h1>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            These doctors have a CareCircle account, so you can send them a request and they reply in the app. Details are
            provided by the doctor. For any other doctor, use Doctor Sharing to send a private link.
          </p>
        </div>
        <Link
          to="/doctor-sharing"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold shadow-sm shrink-0"
        >
          <Share2 className="w-4 h-4" /> My shares
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, speciality or hospital"
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008985] shadow-sm"
          />
        </div>
        {specialties.length > 2 && (
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-white text-xs text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#008985]"
          >
            {specialties.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All specialities' : s}
              </option>
            ))}
          </select>
        )}
      </div>

      {loadError && <div className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {loading ? (
        <p className="text-xs text-slate-400">Loading…</p>
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 text-center text-xs text-slate-500 shadow-sm">
          <Stethoscope className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          {doctors.length === 0 ? 'No doctors have joined CareCircle yet.' : 'No doctors match your search.'}
          <div className="mt-2">
            <Link to="/doctor-sharing" className="font-bold text-[#008985]">
              Share with your own doctor using a link
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((d) => (
            <div key={d._id} className="bg-white rounded-3xl p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#E6F7F3] text-[#008985] font-bold flex items-center justify-center text-sm shrink-0">
                  {getInitials(d.name.replace(/^Dr\.?\s*/i, ''))}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">{d.name}</h3>
                  <p className="text-xs text-[#008985] font-semibold">{d.specialization}</p>
                </div>
              </div>
              <div className="text-[11px] text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" /> {d.hospital}
                </div>
                {d.registrationNumber && (
                  <div className="flex items-center gap-1.5">
                    <BadgeCheck className="w-3.5 h-3.5 text-slate-400" /> Registration no. {d.registrationNumber} (as given by the doctor)
                  </div>
                )}
              </div>
              <Link
                to={`/doctor-sharing?doctor=${d._id}`}
                className="mt-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#013A40] hover:bg-[#024D55] text-white rounded-xl text-xs font-bold"
              >
                <Share2 className="w-4 h-4" /> Request a consultation
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
