import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import axios from 'axios';
import {
  ShieldAlert,
  Phone,
  Droplet,
  AlertTriangle,
  Pill,
  Printer,
  CreditCard,
  User,
  ArrowLeft,
  Check,
  Stethoscope,
  Info,
  Activity,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Allergy severity order, most dangerous first.
const SEVERITY_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const SEVERITY_STYLE = {
  Critical: 'bg-rose-200 text-rose-800',
  High: 'bg-orange-200 text-orange-800',
  Medium: 'bg-amber-100 text-amber-800',
  Low: 'bg-slate-200 text-slate-700',
};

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

const formatDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const NOT_RECORDED = <span className="text-slate-500 font-normal italic">Not recorded</span>;

export default function EmergencyView() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user, members } = useAuth();
  const isFamilyOwner = Boolean(user && user.role !== 'doctor');

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [error, setError] = useState('');
  const [showWalletCard, setShowWalletCard] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Logged-in owner opening /emergency without a code: jump to their first member.
  useEffect(() => {
    if (!code && isFamilyOwner && members && members.length > 0 && members[0].emergencyCode) {
      navigate(`/emergency/${members[0].emergencyCode}`, { replace: true });
    }
  }, [code, isFamilyOwner, members, navigate]);

  useEffect(() => {
    if (!code) {
      setProfile(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    axios
      .get(`/api/emergency/${encodeURIComponent(code)}`)
      .then((res) => {
        if (cancelled) return;
        if (res.data?.success && res.data.emergencyProfile) {
          setProfile(res.data.emergencyProfile);
        } else {
          setProfile(null);
          setError('Emergency profile could not be loaded.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setProfile(null);
        if (err.response) {
          setError(err.response.data?.message || 'Emergency profile not found.');
        } else {
          setError('Cannot reach CareCircle right now. Check the internet connection and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const currentEmergencyUrl = profile ? `${window.location.origin}/emergency/${profile.emergencyCode}` : '';

  const handlePrint = () => window.print();

  const handleCopyLink = () => {
    if (navigator.clipboard?.writeText && currentEmergencyUrl) {
      navigator.clipboard.writeText(currentEmergencyUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  // Only the logged-in owner's own members are ever listed; public visitors see one profile.
  const ownMembers = isFamilyOwner ? (members || []).filter((m) => m.emergencyCode) : [];

  const allergies = [...(profile?.criticalAllergies || [])].sort(
    (a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9)
  );
  const severeAllergies = allergies.filter((a) => a.severity === 'Critical' || a.severity === 'High');
  const conditions = profile?.chronicConditions || [];
  const medications = profile?.activeMedications || [];
  const contact = profile?.emergencyContact || {};
  const doctor = profile?.primaryDoctor || {};
  const age = getAge(profile?.dateOfBirth);

  return (
    <div className="min-h-screen bg-canvas text-slate-800 pb-16">
      {/* Top Action Bar */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 print:hidden border border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          {user ? (
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-900 hover:text-brand-500 bg-brand-50 hover:bg-brand-50 px-3 py-2 rounded-xl transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to dashboard</span>
            </Link>
          ) : (
            <span className="text-base font-bold text-brand-900">CareCircle</span>
          )}

          <div className="hidden sm:flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse"></span>
            <span className="text-sm font-semibold text-rose-700">Emergency medical information</span>
          </div>

          {profile ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowWalletCard(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-sm font-semibold transition-all cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 text-rose-600" />
                <span>Wallet card</span>
              </button>
              <button
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-all cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print</span>
              </button>
            </div>
          ) : (
            <span />
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Owner-only member switcher */}
        {ownMembers.length > 1 && (
          <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/70 print:hidden">
            <div className="text-xs font-semibold text-slate-500 mb-2.5">
              Your family's emergency profiles
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ownMembers.map((m) => {
                const isActive = m.emergencyCode === code;
                return (
                  <button
                    key={m._id}
                    onClick={() => navigate(`/emergency/${m.emergencyCode}`, { replace: true })}
                    className={`p-2.5 sm:p-3 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isActive
                        ? 'bg-brand-900 text-white ring-2 ring-brand-500'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-sm font-semibold truncate">{m.fullName}</span>
                      <span
                        className={`text-xs font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          isActive ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {m.bloodGroup || '?'}
                      </span>
                    </div>
                    <span className={`text-xs ${isActive ? 'text-brand-300' : 'text-slate-500 font-medium'}`}>
                      {m.relation}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {loading && (
          <div className="bg-white rounded-2xl p-10 text-center text-base font-semibold text-slate-500 border border-line">
            Loading emergency profile…
          </div>
        )}

        {!loading && !profile && (
          <div className="bg-white rounded-2xl p-8 sm:p-10 text-center space-y-3 border border-slate-200/70">
            <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
            <h1 className="text-xl font-bold text-slate-900">
              {code ? 'Emergency profile unavailable' : 'No emergency profile selected'}
            </h1>
            <p className="text-base text-slate-500 max-w-md mx-auto">
              {code
                ? error
                : isFamilyOwner
                ? 'Add a family member first. Each member gets their own emergency QR code.'
                : 'Scan a CareCircle emergency QR code or open the emergency link to view a profile.'}
            </p>
            {code && (
              <p className="text-sm text-slate-500">
                If this is a medical emergency, call <strong className="text-rose-700">112</strong> immediately.
              </p>
            )}
          </div>
        )}

        {!loading && profile && (
          <section className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/70 space-y-6">
            {/* Identity & blood group */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div className="flex items-start sm:items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200/80">
                      Emergency profile
                    </span>
                    {age !== null && <span className="text-sm text-slate-500 font-medium">• Age {age}</span>}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">{profile.fullName}</h1>
                  <p className="text-sm text-slate-500 font-medium mt-0.5">
                    Gender: <strong className="text-slate-700">{profile.gender || '—'}</strong>
                    {profile.dateOfBirth && <> • DOB: {formatDate(profile.dateOfBirth)}</>}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-5 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-center">
                  <span className="text-xs font-semibold text-rose-600 block">Blood group</span>
                  <div className="text-2xl font-bold text-rose-600 flex items-center justify-center gap-1 mt-0.5 tabular-nums">
                    <Droplet className="w-5 h-5 fill-rose-500 text-rose-500" />
                    <span>{profile.bloodGroup && profile.bloodGroup !== 'Unknown' ? profile.bloodGroup : 'Unknown'}</span>
                  </div>
                </div>
                <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-xs font-semibold text-slate-500 block">Emergency code</span>
                  <span className="text-sm tabular-nums font-semibold text-slate-800 block mt-1">{profile.emergencyCode}</span>
                </div>
              </div>
            </div>

            {/* Severe allergy banner (only from recorded data) */}
            {severeAllergies.length > 0 && (
              <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-300 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-rose-900">
                    Severe allergies: {severeAllergies.map((a) => a.title).join(', ')}
                  </h2>
                  <p className="text-sm text-rose-800 mt-0.5">Recorded by the family. Verify with the patient or caregiver when possible.</p>
                </div>
              </div>
            )}

            {/* Contacts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-brand-50 border border-brand-100 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-brand-600 mb-2">
                    <User className="w-4 h-4" />
                    <span className="text-sm font-semibold">Emergency contact</span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{contact.name || NOT_RECORDED}</h3>
                  {contact.relation && <span className="text-sm text-slate-600 font-medium">{contact.relation}</span>}
                  <div className="mt-3 text-sm tabular-nums font-semibold text-slate-800">Phone: {contact.phone || NOT_RECORDED}</div>
                </div>
                {contact.phone && (
                  <a
                    href={`tel:${contact.phone}`}
                    className="w-full py-2.5 px-4 bg-brand-900 hover:bg-brand-800 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer print:hidden"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call emergency contact</span>
                  </a>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-amber-800 mb-2">
                    <Stethoscope className="w-4 h-4" />
                    <span className="text-sm font-semibold">Primary doctor</span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{doctor.name || NOT_RECORDED}</h3>
                  {doctor.hospital && (
                    <span className="text-sm text-slate-600 font-medium block mt-0.5">
                      <strong className="text-slate-800">Hospital: </strong>
                      {doctor.hospital}
                    </span>
                  )}
                  {doctor.phone && <div className="mt-3 text-sm tabular-nums font-semibold text-slate-800">Phone: {doctor.phone}</div>}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 print:hidden">
                  {doctor.phone ? (
                    <a
                      href={`tel:${doctor.phone}`}
                      className="py-2.5 px-3 bg-white hover:bg-slate-50 border border-amber-300 text-slate-800 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
                    >
                      <Phone className="w-3.5 h-3.5 text-amber-700" />
                      <span>Call doctor</span>
                    </a>
                  ) : (
                    <span />
                  )}
                  <a
                    href="tel:112"
                    className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Emergency (112)</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Allergies */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 text-rose-600 border-b border-slate-100 pb-2">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="text-base font-bold text-slate-900">Allergies</h3>
              </div>
              {allergies.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {allergies.map((allergy) => (
                    <div key={allergy._id} className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                      <div className="flex items-center justify-between font-semibold text-base text-slate-900 gap-2">
                        <span>{allergy.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-xs font-bold ${
                            SEVERITY_STYLE[allergy.severity] || SEVERITY_STYLE.Low
                          }`}
                        >
                          {allergy.severity}
                        </span>
                      </div>
                      {allergy.notes && <p className="text-sm text-slate-700 leading-relaxed">{allergy.notes}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 italic">No allergies recorded by the family.</p>
              )}
            </div>

            {/* Chronic conditions */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 text-brand-600 border-b border-slate-100 pb-2">
                <Activity className="w-4 h-4" />
                <h3 className="text-base font-bold text-slate-900">Chronic conditions</h3>
              </div>
              {conditions.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {conditions.map((c) => (
                    <div key={c._id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                      <h4 className="font-semibold text-slate-900 text-sm">{c.title}</h4>
                      {c.diagnosedDate && (
                        <span className="text-xs text-slate-500">Diagnosed: {formatDate(c.diagnosedDate)}</span>
                      )}
                      {c.notes && <p className="text-xs text-slate-600">{c.notes}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 italic">No chronic conditions recorded by the family.</p>
              )}
            </div>

            {/* Active medications */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 text-brand-600 border-b border-slate-100 pb-2">
                <Pill className="w-4 h-4" />
                <h3 className="text-base font-bold text-slate-900">Current medicines</h3>
              </div>
              {medications.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {medications.map((med, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                    >
                      <div>
                        <h4 className="font-semibold text-slate-900 text-sm">{med.medicineName}</h4>
                        <span className="text-xs text-slate-500 font-medium">
                          Dosage: <strong className="text-slate-800 font-semibold">{med.dosage}</strong>
                          {med.frequency && <> • {med.frequency}</>}
                        </span>
                      </div>
                      {med.purpose && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-lg bg-brand-50 text-brand-600 shrink-0">
                          {med.purpose}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 italic">No current medications recorded by the family.</p>
              )}
            </div>

            {/* QR & sharing (owner only) */}
            {isFamilyOwner && (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-left print:hidden">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-rose-600 block">
                    For first responders
                  </span>
                  <h4 className="text-base font-semibold text-slate-900">Emergency QR code</h4>
                  <p className="text-sm text-slate-500 max-w-md">
                    Anyone who scans this code sees the information on this page without logging in. Keep it on a wallet
                    card or phone lock screen.
                  </p>
                  <div className="pt-2 flex items-center gap-2 justify-center sm:justify-start">
                    <button
                      onClick={handleCopyLink}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Info className="w-3.5 h-3.5 text-slate-500" />}
                      <span>{copiedLink ? 'Copied Emergency Link!' : 'Copy emergency link'}</span>
                    </button>
                  </div>
                </div>
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shrink-0">
                  <QRCodeSVG value={currentEmergencyUrl} size={110} level="M" />
                  <span className="text-xs tabular-nums font-semibold text-slate-500 block text-center mt-1">
                    {profile.emergencyCode}
                  </span>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-500 text-center">
              Information entered by the patient's family. It is not a medical diagnosis.
            </p>
          </section>
        )}
      </main>

      {/* Printable wallet card */}
      {showWalletCard && profile && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white print:static">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-pop space-y-6 print:shadow-none print:p-0">
            <div className="flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-brand-600" />
                <h3 className="font-semibold text-slate-900 text-base">Printable emergency wallet card</h3>
              </div>
              <button
                onClick={() => setShowWalletCard(false)}
                className="text-sm text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="border-2 border-slate-800 rounded-2xl overflow-hidden bg-white mx-auto max-w-md print:border-2 print:border-black">
              <div className="bg-rose-700 text-white px-4 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-white" />
                  <span className="font-bold text-sm">Emergency medical ID</span>
                </div>
                <span className="bg-white text-rose-700 font-bold text-sm px-2 py-0.5 rounded tabular-nums">
                  BLOOD: {profile.bloodGroup || 'Unknown'}
                </span>
              </div>

              <div className="p-4 grid grid-cols-3 gap-3 items-center">
                <div className="col-span-2 space-y-1.5 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 font-semibold block">Patient name</span>
                    <div className="font-bold text-base text-slate-900 leading-tight">{profile.fullName}</div>
                    {age !== null && <span className="text-xs text-slate-600 font-medium">Age: {age}</span>}
                  </div>

                  {severeAllergies.length > 0 && (
                    <div className="pt-1">
                      <span className="text-xs text-rose-600 font-bold block">Severe Allergies:</span>
                      <div className="text-xs font-semibold text-slate-900 leading-tight">
                        {severeAllergies.map((a) => a.title).join(', ')}
                      </div>
                    </div>
                  )}

                  {contact.phone && (
                    <div className="pt-1">
                      <span className="text-xs text-slate-500 font-semibold block">Emergency Contact:</span>
                      <div className="text-sm font-bold text-rose-700 tabular-nums">
                        {contact.name ? `${contact.name}: ` : ''}
                        {contact.phone}
                      </div>
                    </div>
                  )}

                  {doctor.name && (
                    <div>
                      <span className="text-xs text-slate-500 font-semibold block">Doctor:</span>
                      <div className="text-xs font-semibold text-slate-800">
                        {doctor.name}
                        {doctor.phone ? ` (${doctor.phone})` : ''}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center justify-center text-center pl-2 border-l border-slate-200">
                  <QRCodeSVG value={currentEmergencyUrl} size={84} level="M" />
                  <span className="text-xs font-semibold text-slate-500 mt-1 tabular-nums">Scan for details</span>
                </div>
              </div>

              <div className="bg-slate-100 px-4 py-1.5 flex items-center justify-between text-xs text-slate-500 font-medium border-t border-slate-200">
                <span>CareCircle</span>
                <span className="tabular-nums font-semibold">ID: {profile.emergencyCode}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setShowWalletCard(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Print wallet card</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
