const nodemailer = require('nodemailer');

// Email is only sent when SMTP is configured (SMTP_HOST etc. in .env).
// Without it, development prints the message to the console instead, and
// production reports that email is not set up.
const isConfigured = () => Boolean(process.env.SMTP_HOST);

let transport;
const getTransport = () => {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
};

// Returns 'sent', 'logged' (development without SMTP) or 'unavailable'.
const sendMail = async ({ to, subject, text }) => {
  if (isConfigured()) {
    await getTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return 'sent';
  }
  if (process.env.NODE_ENV !== 'production') {
    if (process.env.NODE_ENV !== 'test') console.log(`\n[mail, not sent: SMTP not set up]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return 'logged';
  }
  console.error('Password reset requested but SMTP is not configured (set SMTP_HOST).');
  return 'unavailable';
};

// What is missing for password reset emails, in plain words. Empty when ready.
const mailSetupProblems = () => {
  const problems = [];
  if (!process.env.SMTP_HOST) problems.push('SMTP_HOST is not set, so no email can be sent.');
  if (process.env.SMTP_USER && !process.env.SMTP_PASS) problems.push('SMTP_USER is set but SMTP_PASS is empty.');
  if (process.env.SMTP_HOST && !process.env.MAIL_FROM && !process.env.SMTP_USER) {
    problems.push('Set MAIL_FROM (or SMTP_USER) so emails have a sender.');
  }
  const clientUrl = (process.env.CLIENT_URL || '').split(',')[0].trim();
  if (!process.env.APP_URL && !clientUrl) problems.push('APP_URL is not set, so reset links have no address.');
  return problems;
};

// Log in to the mail server without sending anything. Resolves true or throws.
const verifyMail = () => getTransport().verify();

// A plain-words hint for common mail server errors.
const mailErrorHint = (err) => {
  const msg = `${err.code || ''} ${err.responseCode || ''} ${err.message || ''}`;
  if (/EAUTH|535|534|Invalid login|Username and Password/i.test(msg)) {
    return 'The mail server refused the login. Check SMTP_USER and SMTP_PASS. Gmail needs an App Password, not your normal password.';
  }
  if (/ENOTFOUND|EAI_AGAIN/i.test(msg)) return 'SMTP_HOST could not be found. Check the spelling.';
  if (/ECONNREFUSED|ETIMEDOUT|ESOCKET|ECONNECTION/i.test(msg)) {
    return 'Could not reach the mail server. Check SMTP_PORT (587, or 465 with SMTP_SECURE=true) and that your host allows outgoing mail.';
  }
  if (/wrong version number|SSL/i.test(msg)) return 'SMTP_SECURE does not match the port: use true with 465, false with 587.';
  return '';
};

module.exports = { sendMail, isConfigured, mailSetupProblems, verifyMail, mailErrorHint };
