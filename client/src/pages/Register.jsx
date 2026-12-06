import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserPlus, AlertCircle, Stethoscope, Users, CheckCircle2 } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';
import AuthLayout from '../components/AuthLayout';
import Logo from '../components/Logo';

const COMMON_SPECIALTIES = [
  'Cardiology (Heart & Vascular)',
  'General Medicine / Physician',
  'Pediatrics (Child Healthcare)',
  'Orthopedics (Bone & Joint)',
  'Neurology (Brain & Spine)',
  'Pulmonology (Chest & Lungs)',
  'Dermatology (Skin & Hair)',
  'Endocrinology & Diabetology',
  'Gynecology & Obstetrics',
];

export default function Register() {
  usePageTitle('Create your account');
  const [role, setRole] = useState('family'); // 'family' | 'doctor'
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    // Family specific
    familyName: '',
    bloodGroup: 'Unknown',
    // Doctor specific
    specialization: 'Cardiology (Heart & Vascular)',
    hospital: '',
    registrationNumber: '',
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { user, loading: authLoading, register } = useAuth();
  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const payload = {
      ...formData,
      role: role === 'doctor' ? 'doctor' : 'family_owner',
    };

    try {
      const res = await register(payload);
      setLoading(false);
      if (res.success) {
        if (role === 'doctor') {
          navigate('/doctor');
        } else {
          navigate('/');
        }
      } else {
        setError(res.message || 'Registration failed');
      }
    } catch (err) {
      setLoading(false);
      setError(err.message || 'Registration error');
    }
  };

  if (!authLoading && user) return <Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />;

  return (
    <AuthLayout>
      <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full border border-line space-y-6">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <Logo className="lg:hidden mb-3" />
          <h1 className="text-2xl font-bold text-brand-900 tracking-tight">
            Create your account
          </h1>
          <p className="text-sm text-slate-600">
            {role === 'doctor'
              ? 'For doctors who receive records shared by families'
              : "Keep your family's health records, medicines and emergency details together"}
          </p>
        </div>

        {/* Dual Role Segmented Selector */}
        <div className="bg-slate-100 p-1 rounded-2xl flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setRole('family');
              setError('');
            }}
            className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              role === 'family'
                ? 'bg-white text-brand-900 border border-line'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4 text-brand-700" />
            <span>Family account</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('doctor');
              setError('');
            }}
            className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              role === 'doctor'
                ? 'bg-brand-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-4 h-4 text-brand-700" />
            <span>Doctor profile</span>
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 text-rose-700 p-3.5 rounded-xl flex items-center gap-2 text-sm font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          {/* Name Field */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {role === 'doctor' ? 'Full name and title' : 'Your full name'}
            </label>
            <input
              type="text"
              required
              placeholder={role === 'doctor' ? 'e.g. Dr. Arvind Mehta, MD' : 'e.g. Siddharth Sharma'}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          {/* DOCTOR-SPECIFIC FIELDS */}
          {role === 'doctor' ? (
            <>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Clinical Specialty / Department
                </label>
                <select
                  required
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
                  value={formData.specialization}
                  onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                >
                  {COMMON_SPECIALTIES.map((spec, i) => (
                    <option key={i} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Hospital or clinic, and city
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Apollo Hospital, Mathura"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
                    value={formData.hospital}
                    onChange={(e) => setFormData({ ...formData, hospital: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Medical License / Reg No.
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="MCI-CARD-99214"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
                    value={formData.registrationNumber}
                    onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })}
                  />
                </div>
              </div>
            </>
          ) : (
            /* FAMILY-SPECIFIC FIELDS */
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Family name
                </label>
                <input
                  type="text"
                  placeholder="Sharma Family"
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
                  value={formData.familyName}
                  onChange={(e) => setFormData({ ...formData, familyName: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Your blood group
                </label>
                <select
                  className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-semibold"
                  value={formData.bloodGroup}
                  onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                >
                  <option value="Unknown">Don't know</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                </select>
              </div>
            </div>
          )}

          {/* Email & Password */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {role === 'doctor' ? 'Doctor work email' : 'Family account email'}
            </label>
            <input
              type="email"
              required
              placeholder={role === 'doctor' ? 'doctor@hospital.com' : 'siddharth@gmail.com'}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Password (at least 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-brand-900 hover:bg-brand-800 text-white rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-brand-300" />
            {loading
              ? 'Creating Profile...'
              : role === 'doctor'
              ? 'Create doctor account'
              : 'Create family account'}
          </button>
          <p className="text-xs text-slate-500 text-center">
            By creating an account you agree to how we handle data, set out on the{' '}
            <Link to="/privacy" className="font-semibold text-brand-700 underline underline-offset-2">privacy page</Link>.
          </p>
        </form>

        <div className="text-center text-sm text-slate-500 border-t border-slate-100 pt-4">
          Already registered on CareCircle?{' '}
          <Link to="/login" className="text-brand-600 font-semibold hover:underline">
            Sign in
          </Link>
        </div>

      </div>
    </AuthLayout>
  );
}
