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

module.exports = { sendMail, isConfigured };
