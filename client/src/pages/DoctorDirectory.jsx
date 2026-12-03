import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Stethoscope, Building2, BadgeCheck, Share2 } from 'lucide-react';
import api from '../services/api';
import { getInitials } from './FamilyMembers';
import Skeleton from '../components/Skeleton';
import usePageTitle from '../hooks/usePageTitle';

// Lists doctors who have registered on CareCircle. Registration details are
// self-declared by the doctor and are shown as such (not "verified").
export default function DoctorDirectory() {
  usePageTitle('Find doctors');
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
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Doctors on CareCircle</h1>
          <p className="text-base text-slate-600 mt-1 max-w-xl">
            These doctors have a CareCircle account, so you can send them a request and they reply in the app. Details are
            provided by the doctor. For any other doctor, use Doctor sharing to send a private link.
          </p>
        </div>
        <Link
          to="/doctor-sharing"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold shrink-0 border border-line"
        >
          <Share2 className="w-4 h-4" /> My shares
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, speciality or hospital"
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white text-sm text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 border border-line"
          />
        </div>
        {specialties.length > 2 && (
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-600 border border-line"
          >
            {specialties.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All specialities' : s}
              </option>
            ))}
          </select>
        )}
      </div>

      {loadError && <div className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-50 text-amber-800">{loadError}</div>}

      {loading ? (
        <Skeleton variant="cards" rows={2} />
      ) : visible.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-line">
          <Stethoscope className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          {doctors.length === 0 ? 'No doctors have joined CareCircle yet.' : 'No doctors match your search.'}
          <div className="mt-2">
            <Link to="/doctor-sharing" className="font-semibold text-brand-600">
              Share with your own doctor using a link
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visible.map((d) => (
            <div key={d._id} className="bg-white rounded-2xl p-5 flex flex-col gap-4 border border-line">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 font-semibold flex items-center justify-center text-base shrink-0">
                  {getInitials(d.name.replace(/^Dr\.?\s*/i, ''))}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900">{d.name}</h3>
                  <p className="text-sm text-brand-600 font-semibold">{d.specialization}</p>
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-500" /> {d.hospital}
                </div>
                {d.registrationNumber && (
                  <div className="flex items-center gap-1.5">
                    <BadgeCheck className="w-3.5 h-3.5 text-slate-500" /> Registration no. {d.registrationNumber} (as given by the doctor)
                  </div>
                )}
              </div>
              <Link
                to={`/doctor-sharing?doctor=${d._id}`}
                className="mt-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-900 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold"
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
