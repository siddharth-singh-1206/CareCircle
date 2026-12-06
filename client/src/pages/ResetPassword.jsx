import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, KeyRound } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/AuthLayout';
import Logo from '../components/Logo';
import usePageTitle from '../hooks/usePageTitle';

export default function ResetPassword() {
  usePageTitle('Choose a new password');
  const { token } = useParams();
  const navigate = useNavigate();
  const { startSession } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('The two passwords are not the same.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.post('/auth/reset-password', { token, password });
      await startSession(res.data);
      navigate(res.data.user?.role === 'doctor' ? '/doctor' : '/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach CareCircle right now. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <AuthLayout>
      <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full border border-line space-y-6">
        <div className="text-center space-y-2">
          <Logo className="lg:hidden mb-3" />
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Choose a new password</h1>
          <p className="text-base text-slate-600">At least 8 characters. You'll be signed out on every other device.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-800 p-3.5 rounded-xl flex items-start gap-2 text-sm font-semibold" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {error}{' '}
                {/expired|not valid/.test(error) && <Link to="/forgot-password" className="underline">Ask for a new link</Link>}
              </span>
            </div>
          )}
          <div>
            <label htmlFor="rp-new" className="block text-sm font-semibold text-slate-700 mb-1.5">New password</label>
            <input id="rp-new" type="password" required minLength={8} autoComplete="new-password" className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label htmlFor="rp-confirm" className="block text-sm font-semibold text-slate-700 mb-1.5">Type it again</label>
            <input id="rp-confirm" type="password" required minLength={8} autoComplete="new-password" className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <button type="submit" disabled={saving} className="w-full py-3 bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white rounded-xl font-semibold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer">
            <KeyRound className="w-4 h-4" /> {saving ? 'Saving…' : 'Save new password'}
          </button>
        </form>
      </div>
    </AuthLayout>
  );
}
