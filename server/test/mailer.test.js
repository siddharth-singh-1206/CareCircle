const { test } = require('node:test');
const assert = require('node:assert');
const { mailSetupProblems, mailErrorHint } = require('../src/utils/mailer');

const withEnv = (vars, fn) => {
  const keys = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'APP_URL', 'CLIENT_URL'];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  keys.forEach((k) => delete process.env[k]);
  Object.assign(process.env, vars);
  try {
    fn();
  } finally {
    keys.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  }
};

test('mail setup: names what is missing', () => {
  withEnv({}, () => {
    const p = mailSetupProblems().join(' ');
    assert.match(p, /SMTP_HOST/);
    assert.match(p, /APP_URL/);
  });
  withEnv({ SMTP_HOST: 'smtp.example.com', SMTP_USER: 'a@example.com' }, () => {
    assert.match(mailSetupProblems().join(' '), /SMTP_PASS/);
  });
});

test('mail setup: complete settings report no problems', () => {
  withEnv(
    { SMTP_HOST: 'smtp.example.com', SMTP_USER: 'a@example.com', SMTP_PASS: 'x', APP_URL: 'https://care.example.com' },
    () => assert.deepStrictEqual(mailSetupProblems(), [])
  );
  withEnv({ SMTP_HOST: 'smtp.example.com', MAIL_FROM: 'Care <a@example.com>', CLIENT_URL: 'https://care.example.com' }, () =>
    assert.deepStrictEqual(mailSetupProblems(), [])
  );
});

test('mail errors: plain hints for common failures', () => {
  assert.match(mailErrorHint({ code: 'EAUTH', responseCode: 535 }), /App Password/);
  assert.match(mailErrorHint({ code: 'ECONNREFUSED' }), /SMTP_PORT/);
  assert.match(mailErrorHint({ code: 'EDNS', message: 'getaddrinfo ENOTFOUND smtp.nope' }), /SMTP_HOST/);
  assert.strictEqual(mailErrorHint({ message: 'something else' }), '');
});
