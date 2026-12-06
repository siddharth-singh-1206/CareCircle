import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import api from '../services/api';
import AuthLayout from '../components/AuthLayout';
import Logo from '../components/Logo';
import usePageTitle from '../hooks/usePageTitle';

export default function ForgotPassword() {
  usePageTitle('Reset password');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null); // { message, devResetUrl }
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setSent(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot reach CareCircle right now. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout>
      <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-md w-full border border-line space-y-6">
        <div className="text-center space-y-2">
          <Logo className="lg:hidden mb-3" />
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Reset your password</h1>
          <p className="text-base text-slate-600">Enter the email you sign in with. We'll send a link to choose a new password.</p>
        </div>

        {sent ? (
          <div className="space-y-4">
            <div className="bg-emerald-50 text-emerald-900 p-4 rounded-xl flex items-start gap-2.5 text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{sent.message} Check your spam folder if it doesn't arrive.</span>
            </div>
            {sent.devResetUrl && (
              <a href={sent.devResetUrl} className="block text-center text-sm font-semibold text-brand-700 underline underline-offset-2">
                Open the reset link (development only: email is not set up)
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <div className="bg-red-50 text-red-800 p-3.5 rounded-xl flex items-center gap-2 text-sm font-semibold" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}
            <div>
              <label htmlFor="fp-email" className="block text-sm font-semibold text-slate-700 mb-1.5">Email</label>
              <input id="fp-email" type="email" required autoComplete="email" placeholder="you@example.com" className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button type="submit" disabled={sending} className="w-full py-3 bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white rounded-xl font-semibold text-base transition-colors flex items-center justify-center gap-2 cursor-pointer">
              <Mail className="w-4 h-4" /> {sending ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}

        <p className="text-center text-sm text-slate-600 border-t border-line pt-4">
          Remembered it? <Link to="/login" className="font-semibold text-brand-700">Back to sign in</Link>
        </p>
      </div>
    </AuthLayout>
  );
}
