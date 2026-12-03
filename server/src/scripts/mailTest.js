// Check the email setup: npm run mail:test -- you@example.com
// Logs in to the mail server and sends one test email to the given address.
require('dotenv').config();
const { sendMail, mailSetupProblems, verifyMail, mailErrorHint, isConfigured } = require('../utils/mailer');

const run = async () => {
  const to = process.argv[2];
  const problems = mailSetupProblems();
  if (problems.length) {
    console.error('Email is not ready. Fix these in server/.env:');
    problems.forEach((p) => console.error(`  - ${p}`));
    if (!isConfigured()) process.exit(1);
  }

  console.log(`Logging in to ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587}…`);
  await verifyMail();
  console.log('Login OK.');

  if (!to) {
    console.log('Add an address to also send a test email: npm run mail:test -- you@example.com');
    return;
  }
  await sendMail({
    to,
    subject: 'CareCircle test email',
    text: 'Email from CareCircle works. Password reset links will arrive like this one.',
  });
  console.log(`Test email sent to ${to}. Check the inbox and the spam folder.`);
};

run().catch((err) => {
  console.error(`Failed: ${err.message}`);
  const hint = mailErrorHint(err);
  if (hint) console.error(hint);
  process.exit(1);
});
