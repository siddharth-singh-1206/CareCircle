const dotenv = require('dotenv');

// Load environment variables before anything reads them.
dotenv.config();

// Fail fast if production is started without a JWT secret.
require('./middleware/auth').getJwtSecret();

const connectDB = require('./config/db');
const app = require('./app');

const { mailSetupProblems, verifyMail, mailErrorHint } = require('./utils/mailer');

const PORT = process.env.PORT || 5000;

// Say at startup whether password reset emails will work, so a missing or
// wrong mail setup shows up in the logs rather than when someone is locked out.
const checkMail = () => {
  const production = process.env.NODE_ENV === 'production';
  const problems = mailSetupProblems();
  if (problems.length) {
    if (!production) {
      console.log('ℹ️  Email not set up: password reset links are printed here instead.');
      return;
    }
    console.error('⚠️  Password reset emails will not work:');
    problems.forEach((p) => console.error(`   - ${p}`));
    return;
  }
  verifyMail()
    .then(() => console.log(`📧 Mail server ready (${process.env.SMTP_HOST})`))
    .catch((err) => {
      console.error(`⚠️  Cannot log in to the mail server ${process.env.SMTP_HOST}: ${err.message}`);
      const hint = mailErrorHint(err);
      if (hint) console.error(`   ${hint}`);
    });
};

// Start accepting requests only once the database is reachable.
connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 CareCircle API Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
      checkMail();
    });
  })
  .catch(() => {
    process.exit(1);
  });
