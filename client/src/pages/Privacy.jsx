import React from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import usePageTitle from '../hooks/usePageTitle';

const Block = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
    <div className="text-base text-slate-700 leading-relaxed space-y-2">{children}</div>
  </section>
);

export default function Privacy() {
  usePageTitle('Privacy');
  return (
    <div className="min-h-screen px-4 sm:px-6 py-8 sm:py-12">
      <article className="max-w-2xl mx-auto bg-white rounded-2xl border border-line p-6 sm:p-10 space-y-7">
        <header className="space-y-3">
          <Link to="/" aria-label="CareCircle home"><Logo /></Link>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">How CareCircle handles your data</h1>
          <p className="text-base text-slate-600">Plain words, no small print. Last updated December 2026.</p>
        </header>

        <Block title="What we keep">
          <p>
            Your name, email and a scrambled form of your password. For each family member you add: name, age, blood group,
            allergies, conditions, past treatments, medicines and dose history, emergency contacts, and the documents you upload.
          </p>
        </Block>

        <Block title="Who can see it">
          <p>Only people signed in to your family account.</p>
          <p>
            A doctor sees a member's details only after you create a share for them. Each share covers the parts you pick,
            ends at the time you set, and you can end it earlier from Doctor sharing.
          </p>
          <p>
            Anyone holding a member's emergency code or QR card can see that member's emergency page: blood group, allergies,
            conditions, medicines and emergency contacts. If a card is lost, open the emergency page and choose New code; the old
            code stops working at once.
          </p>
        </Block>

        <Block title="What we don't do">
          <p>We don't sell your data, show ads, or share it with anyone you haven't chosen.</p>
        </Block>

        <Block title="Your choices">
          <p>From Settings you can change your password, sign out on every device, download everything as one file, and delete your account.</p>
          <p>Deleting the account removes every member, medicine, record, document and share for good.</p>
        </Block>

        <Block title="Email">
          <p>We email you only to reset your password when you ask for it.</p>
        </Block>

        <Block title="Not a medical service">
          <p>CareCircle helps you keep records and reminders. It does not give medical advice. In an emergency, call 112.</p>
        </Block>

        <footer className="pt-5 border-t border-line text-sm text-slate-600 flex flex-wrap gap-4">
          <Link to="/login" className="font-semibold text-brand-700">Sign in</Link>
          <Link to="/register" className="font-semibold text-brand-700">Create an account</Link>
        </footer>
      </article>
    </div>
  );
}
