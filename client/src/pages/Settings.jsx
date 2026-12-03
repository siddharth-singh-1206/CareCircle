import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Download, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../components/Dialog';
import usePageTitle from '../hooks/usePageTitle';

const Card = ({ title, body, children, danger }) => (
  <section className="bg-white rounded-2xl border border-line p-5 sm:p-6 space-y-4">
    <div>
      <h2 className={`text-lg font-semibold ${danger ? 'text-red-800' : 'text-slate-900'}`}>{title}</h2>
      {body && <p className="text-sm text-slate-600 mt-0.5">{body}</p>}
    </div>
    {children}
  </section>
);

export default function Settings() {
  usePageTitle('Settings');
  const { user, family, logout, startSession } = useAuth();
  const dialog = useDialog();
  const navigate = useNavigate();
  const isDoctor = user?.role === 'doctor';

  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwState, setPwState] = useState({ saving: false, error: '', done: false });
  const [busy, setBusy] = useState('');

  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.next !== pw.again) {
      setPwState({ saving: false, error: 'The two new passwords are not the same.', done: false });
      return;
    }
    setPwState({ saving: true, error: '', done: false });
    try {
      const res = await api.put('/auth/password', { currentPassword: pw.current, newPassword: pw.next });
      await startSession(res.data);
      setPw({ current: '', next: '', again: '' });
      setPwState({ saving: false, error: '', done: true });
    } catch (err) {
      setPwState({ saving: false, error: err.response?.data?.message || 'Could not change the password. Try again.', done: false });
    }
  };

  const signOutEverywhere = async () => {
    const ok = await dialog.confirm({
      title: 'Sign out on every device?',
      body: 'This ends every session of this account, including this one. You will need to sign in again.',
      confirmLabel: 'Sign out everywhere',
    });
    if (!ok) return;
    setBusy('logout');
    try {
      await api.post('/auth/logout-all');
    } catch (e) {
      // Signing out here still happens below.
    }
    logout();
    navigate('/login');
  };

  const exportData = async () => {
    setBusy('export');
    try {
      const res = await api.get('/auth/me/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `carecircle-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      await dialog.alert({ title: 'Could not download your data', body: 'Check your connection and try again.' });
    } finally {
      setBusy('');
    }
  };

  const deleteAccount = async () => {
    const password = await dialog.prompt({
      title: 'Delete your account?',
      body: isDoctor
        ? 'Your doctor account will be deleted. Notes you left for families stay with them. This cannot be undone.'
        : 'Your account, every family member, medicine, record, document and doctor share will be deleted for good. Download your data first if you want a copy. This cannot be undone.',
      label: 'Type your password to confirm',
      inputType: 'password',
      confirmLabel: 'Delete everything',
      danger: true,
      validate: (v) => (v ? '' : 'Enter your password.'),
    });
    if (!password) return;
    setBusy('delete');
    try {
      await api.delete('/auth/me', { data: { password } });
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setBusy('');
      await dialog.alert({ title: 'Account not deleted', body: err.response?.data?.message || 'Try again in a moment.' });
    }
  };

  const field = (key, label, auto) => (
    <div>
      <label htmlFor={`pw-${key}`} className="block text-sm font-semibold text-slate-700 mb-1.5">{label}</label>
      <input
        id={`pw-${key}`}
        type="password"
        required
        minLength={key === 'current' ? undefined : 8}
        autoComplete={auto}
        className="w-full px-4 py-2.5 rounded-xl bg-white border border-line text-base text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 transition-all"
        value={pw[key]}
        onChange={(e) => setPw((p) => ({ ...p, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <div className="px-4 sm:px-6 py-6 sm:py-8 max-w-3xl mx-auto space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="text-base text-slate-600 mt-1">
          {user?.name} • {user?.email}
          {!isDoctor && family?.familyName ? ` • ${family.familyName}` : ''}
        </p>
      </header>

      <Card title="Change password" body="At least 8 characters. Other devices are signed out; this one stays signed in.">
        <form onSubmit={changePassword} className="space-y-4 max-w-md">
          {field('current', 'Current password', 'current-password')}
          {field('next', 'New password', 'new-password')}
          {field('again', 'New password again', 'new-password')}
          {pwState.error && (
            <p className="text-sm font-semibold text-red-800 flex items-center gap-2" role="alert">
              <AlertCircle className="w-4 h-4" /> {pwState.error}
            </p>
          )}
          {pwState.done && (
            <p className="text-sm font-semibold text-emerald-800 flex items-center gap-2" role="status">
              <CheckCircle2 className="w-4 h-4" /> Password changed.
            </p>
          )}
          <button
            type="submit"
            disabled={pwState.saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-900 hover:bg-brand-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <KeyRound className="w-4 h-4" /> {pwState.saving ? 'Saving…' : 'Change password'}
          </button>
        </form>
      </Card>

      <Card title="Signed-in devices" body="Lost a phone, or signed in on a shared computer? End every session at once.">
        <button
          type="button"
          onClick={signOutEverywhere}
          disabled={busy === 'logout'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-line hover:border-brand-300 text-slate-800 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-4 h-4" /> Sign out everywhere
        </button>
      </Card>

      <Card
        title="Your data"
        body={
          isDoctor
            ? 'Download what is stored for your account.'
            : 'Download everything stored for your family as one file: members, medicines, records, document details and doctor shares.'
        }
      >
        <button
          type="button"
          onClick={exportData}
          disabled={busy === 'export'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-line hover:border-brand-300 text-slate-800 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4" /> {busy === 'export' ? 'Preparing…' : 'Download my data'}
        </button>
      </Card>

      <Card title="Delete account" body="Removes the account and everything in it for good, including uploaded files." danger>
        <button
          type="button"
          onClick={deleteAccount}
          disabled={busy === 'delete'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-red-300 hover:bg-red-50 text-red-700 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          <Trash2 className="w-4 h-4" /> {busy === 'delete' ? 'Deleting…' : 'Delete account'}
        </button>
      </Card>
    </div>
  );
}
