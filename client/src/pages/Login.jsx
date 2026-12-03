import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { HeartHandshake, LogIn, AlertCircle, Stethoscope, Users } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';

export default function Login() {
  usePageTitle('Sign in');
  const [role, setRole] = useState('family'); // 'family' | 'doctor'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();

  const handleRoleSwitch = (newRole) => {
    setRole(newRole);
    setError('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password, role === 'doctor' ? 'doctor' : 'family_owner');
      if (res.success) {
        // Go by the account's real role, whichever tab was used to sign in.
        if (res.user?.role === 'doctor') {
          navigate('/doctor');
        } else {
          navigate('/');
        }
      } else {
        setError(res.message || 'Invalid email or password');
      }
    } catch (err) {
      setError('Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoFill = () => {
    if (role === 'doctor') {
      setEmail('dr.mehta@apollo.com');
      setPassword('password123');
    } else {
      setEmail('siddharth@carecircle.com');
      setPassword('password123');
    }
  };

  if (!authLoading && user) return <Navigate to={user.role === 'doctor' ? '/doctor' : '/'} replace />;

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-pop space-y-6">
        
        {/* Logo */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-900 text-white flex items-center justify-center mx-auto">
            {role === 'doctor' ? (
              <Stethoscope className="w-6 h-6 text-brand-500" />
            ) : (
              <HeartHandshake className="w-6 h-6 text-brand-500" />
            )}
          </div>
          <h1 className="text-2xl font-bold text-brand-900 tracking-tight">
            CareCircle
          </h1>
          <p className="text-sm text-slate-600">
            {role === 'doctor'
              ? 'See the records families share with you'
              : "Your family's health records, medicines and emergency details in one place"}
          </p>
        </div>

        {/* Dual Role Segmented Selector */}
        <div className="bg-slate-100 p-1 rounded-2xl flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleRoleSwitch('family')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              role === 'family'
                ? 'bg-white text-brand-900 border border-line'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4 text-brand-500" />
            <span>Family</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('doctor')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              role === 'doctor'
                ? 'bg-brand-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-4 h-4 text-brand-500" />
            <span>Doctor</span>
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 text-rose-700 p-3.5 rounded-xl flex items-center gap-2 text-sm font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {role === 'doctor' ? 'Doctor work email' : 'Family account email'}
            </label>
            <input
              type="email"
              required
              placeholder={role === 'doctor' ? 'doctor@hospital.com' : 'you@example.com'}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all font-medium"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-brand-900 hover:bg-brand-800 text-white rounded-xl font-semibold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {loading
              ? 'Signing in…'
              : role === 'doctor'
              ? 'Sign in'
              : 'Sign in'}
          </button>
        </form>

        {/* Demo login helper: development builds only (uses the seed accounts) */}
        {import.meta.env.DEV && (
        <div className="pt-1">
          <button
            type="button"
            onClick={handleDemoFill}
            className="w-full py-2.5 px-3 bg-white hover:bg-slate-50 text-brand-700 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer border border-dashed border-brand-300"
          >
                        {role === 'doctor'
              ? 'Fill in the demo doctor account'
              : 'Fill in the demo family account'}
          </button>
        </div>
        )}

        <div className="text-center text-sm text-slate-500 border-t border-slate-100 pt-4">
          {role === 'doctor' ? (
            <span>
              New doctor?{' '}
              <Link to="/register" className="text-brand-600 font-semibold hover:underline">
                Create a doctor account
              </Link>
            </span>
          ) : (
            <span>
              New to CareCircle?{' '}
              <Link to="/register" className="text-brand-600 font-semibold hover:underline">
                Create a family account
              </Link>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
