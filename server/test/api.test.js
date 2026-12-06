// End-to-end API tests. Run with `npm test` (needs a local MongoDB).
//
// The suite starts the real Express app in-process on a random port against a
// throwaway database, builds all its own data through the API, and drops the
// database afterwards. It refuses to run on a database whose name does not end
// in "_test", because it deletes everything in it.

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret';
const MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/carecircle_test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const app = require('../src/app');
const { uploadPath } = require('../src/utils/files');

const SAMPLE_PDF = fs.readFileSync(path.join(__dirname, '../uploads/sample-thyroid-test.pdf'));
const createdUploads = new Set();
let server;
let BASE;

// ---------- helpers ----------

const api = async (method, url, { token, body } = {}) => {
  const res = await fetch(BASE + '/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    /* non-JSON body */
  }
  return { status: res.status, data };
};

const raw = (url, token) => fetch(BASE + url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, redirect: 'manual' });

let seq = 0;
const email = (prefix) => `${prefix}.${Date.now()}.${++seq}@example.com`;

const registerFamily = async (name = 'Test Owner') => {
  const r = await api('POST', '/auth/register', {
    body: { name, email: email('family'), password: 'password123', familyName: `${name} Family` },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { token: r.data.token, user: r.data.user };
};

const registerDoctor = async (name = 'Dr. Test Doctor') => {
  const mail = email('doctor');
  const r = await api('POST', '/auth/register', {
    body: { name, email: mail, password: 'password123', role: 'doctor', specialization: 'Cardiology', hospital: 'City Hospital', registrationNumber: 'REG-1' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { token: r.data.token, user: r.data.user, email: mail };
};

const addMember = async (token, overrides = {}) => {
  const r = await api('POST', '/members', {
    token,
    body: { fullName: 'Ravi Kumar', relation: 'Father', gender: 'Male', dateOfBirth: '1958-04-10', bloodGroup: 'B+', ...overrides },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.member;
};

const uploadDoc = async (token, memberId, { category = 'Prescription', title = 'Rx', filename = 'rx.pdf', type = 'application/pdf', bytes = SAMPLE_PDF } = {}) => {
  const fd = new FormData();
  fd.append('memberId', memberId);
  fd.append('title', title);
  fd.append('category', category);
  fd.append('file', new Blob([bytes], { type }), filename);
  const res = await fetch(BASE + '/api/documents', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  const data = await res.json();
  if (data.document?.fileUrl) createdUploads.add(data.document.fileUrl);
  return { status: res.status, data };
};

const today = () => new Date().toLocaleDateString('en-CA');

// ---------- lifecycle ----------

before(async () => {
  const dbName = new URL(MONGODB_URI).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run: test database "${dbName}" must end in "_test" (it is wiped).`);
  }
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  BASE = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  // Remove any file the tests uploaded that is still on disk.
  for (const url of createdUploads) {
    const p = uploadPath(url);
    if (p && fs.existsSync(p)) fs.unlinkSync(p);
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  if (server) await new Promise((resolve) => server.close(resolve));
});

// ---------- tests ----------

describe('security headers', () => {
  test('every response carries a strict Content-Security-Policy', async () => {
    const res = await fetch(BASE + '/api/health');
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'(;|$)/, 'no inline or outside scripts');
    assert.match(csp, /frame-ancestors 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  });
});

describe('auth', () => {
  test('family registration creates the owner and a "Self" member', async () => {
    const fam = await registerFamily('Asha Verma');
    const me = await api('GET', '/auth/me', { token: fam.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, 'family_owner');
    assert.equal(me.data.user.password, undefined, 'password hash must never be returned');
    assert.ok(me.data.family.members.length >= 1);
  });

  test('doctor registration requires speciality, hospital and registration number', async () => {
    const r = await api('POST', '/auth/register', {
      body: { name: 'Dr. Incomplete', email: email('doc'), password: 'password123', role: 'doctor' },
    });
    assert.equal(r.status, 400);
  });

  test('duplicate email is rejected', async () => {
    const mail = email('dup');
    const body = { name: 'A', email: mail, password: 'password123' };
    assert.equal((await api('POST', '/auth/register', { body })).status, 201);
    assert.equal((await api('POST', '/auth/register', { body: { ...body, email: mail.toUpperCase() } })).status, 400);
  });

  test('login: correct, wrong password, unknown user, injection attempt', async () => {
    const mail = email('login');
    await api('POST', '/auth/register', { body: { name: 'L', email: mail, password: 'password123' } });
    assert.equal((await api('POST', '/auth/login', { body: { email: mail.toUpperCase(), password: 'password123' } })).status, 200);
    assert.equal((await api('POST', '/auth/login', { body: { email: mail, password: 'wrong-pass' } })).status, 401);
    assert.equal((await api('POST', '/auth/login', { body: { email: email('ghost'), password: 'x', role: 'doctor' } })).status, 401);
    assert.equal((await api('POST', '/auth/login', { body: { email: { $ne: null }, password: 'x' } })).status, 400);
  });

  test('protected routes need a valid token', async () => {
    assert.equal((await api('GET', '/members')).status, 401);
    assert.equal((await api('GET', '/members', { token: 'not.a.token' })).status, 401);
  });

  test('doctor list needs login and lists only doctors', async () => {
    const fam = await registerFamily();
    const doc = await registerDoctor('Dr. Listed');
    assert.equal((await api('GET', '/auth/doctors')).status, 401);
    const r = await api('GET', '/auth/doctors', { token: fam.token });
    assert.equal(r.status, 200);
    assert.ok(r.data.doctors.some((d) => d.email === doc.email));
    assert.ok(r.data.doctors.every((d) => d.password === undefined));
  });

  test('bad JSON and unknown API routes return JSON errors', async () => {
    assert.equal((await api('POST', '/auth/login', { body: '{bad json' })).status, 400);
    const r = await api('GET', '/does-not-exist');
    assert.equal(r.status, 404);
    assert.equal(r.data.success, false);
  });
});

describe('family data isolation', () => {
  let famA;
  let famB;
  let doctor;
  let member;
  let med;
  let doc;

  before(async () => {
    famA = await registerFamily('Family A');
    famB = await registerFamily('Family B');
    doctor = await registerDoctor();
    member = await addMember(famA.token);
    med = (
      await api('POST', '/medications', {
        token: famA.token,
        body: { memberId: member._id, medicineName: 'Amlodipine', dosage: '5 mg', frequency: 'Once daily', timingSlots: [{ slot: 'Morning' }] },
      })
    ).data.medication;
    doc = (await uploadDoc(famA.token, member._id)).data.document;
  });

  test('another family cannot read, change or delete the member', async () => {
    assert.equal((await api('GET', `/members/${member._id}`, { token: famB.token })).status, 403);
    assert.equal((await api('PUT', `/members/${member._id}`, { token: famB.token, body: { fullName: 'X' } })).status, 403);
    assert.equal((await api('DELETE', `/members/${member._id}`, { token: famB.token })).status, 403);
  });

  test('another family sees none of the data in its lists', async () => {
    for (const url of ['/records', '/medications', '/documents', '/shares']) {
      const r = await api('GET', url, { token: famB.token });
      assert.equal(r.status, 200, url);
      const list = r.data.records || r.data.medications || r.data.documents || r.data.grants;
      assert.ok(!JSON.stringify(list).includes(member._id), `${url} leaked another family's data`);
    }
  });

  test('another family cannot change medicines, add records, or share the member', async () => {
    assert.equal((await api('PUT', `/medications/${med._id}`, { token: famB.token, body: { dosage: 'x' } })).status, 403);
    assert.equal((await api('POST', `/medications/${med._id}/log`, { token: famB.token, body: { timeSlot: 'Morning' } })).status, 403);
    assert.equal((await api('POST', '/records', { token: famB.token, body: { memberId: member._id, type: 'allergy', title: 'X' } })).status, 403);
    assert.equal(
      (await api('POST', '/shares', { token: famB.token, body: { memberId: member._id, doctorName: 'Dr. X', permittedCategories: ['allergies'] } })).status,
      403
    );
  });

  test('a doctor account cannot use family routes', async () => {
    for (const url of ['/members', '/records', '/medications', '/medications/schedule/today', '/documents', '/family']) {
      assert.equal((await api('GET', url, { token: doctor.token })).status, 403, url);
    }
    assert.equal((await api('DELETE', `/members/${member._id}`, { token: doctor.token })).status, 403);
    assert.equal((await api('POST', '/shares', { token: doctor.token, body: { memberId: member._id, doctorName: 'Me' } })).status, 403);
  });

  test('document files: owner yes; other family, unshared doctor and anonymous no', async () => {
    const own = await raw(`/api/documents/${doc._id}/file`, famA.token);
    assert.equal(own.status, 200);
    assert.match(own.headers.get('content-type'), /pdf/);
    assert.equal((await raw(`/api/documents/${doc._id}/file`, famB.token)).status, 403);
    assert.equal((await raw(`/api/documents/${doc._id}/file`, doctor.token)).status, 403);
    assert.equal((await raw(`/api/documents/${doc._id}/file`)).status, 401);
  });

  test('uploaded files are never served from /uploads', async () => {
    const res = await raw(doc.fileUrl);
    const body = Buffer.from(await res.arrayBuffer());
    assert.ok(!body.subarray(0, 4).toString().startsWith('%PDF'), 'file served publicly');
  });

  test('member update ignores fields outside the whitelist', async () => {
    const r = await api('PUT', `/members/${member._id}`, { token: famA.token, body: { fullName: 'Ravi K', familyId: famB.user.id } });
    assert.equal(r.status, 200);
    assert.equal(r.data.member.fullName, 'Ravi K');
    assert.notEqual(String(r.data.member.familyId), String(famB.user.id));
  });
});

describe('health records', () => {
  test('add, validate and delete records', async () => {
    const fam = await registerFamily();
    const m = await addMember(fam.token);
    const ok = await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'allergy', title: 'Penicillin', severity: 'Critical' } });
    assert.equal(ok.status, 201);
    assert.equal((await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'bogus', title: 'X' } })).status, 400);
    assert.equal((await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'allergy' } })).status, 400);
    const vital = await api('POST', '/records', {
      token: fam.token,
      body: { memberId: m._id, type: 'vital', title: 'BP check', vitalData: { systolicBP: 130, diastolicBP: 85 } },
    });
    assert.equal(vital.status, 201);
    const detail = await api('GET', `/members/${m._id}`, { token: fam.token });
    assert.equal(detail.status, 200);
    assert.equal((await api('DELETE', `/records/${ok.data.record._id}`, { token: fam.token })).status, 200);
  });
});

describe('medicines and doses', () => {
  let fam;
  let m;

  before(async () => {
    fam = await registerFamily();
    m = await addMember(fam.token);
  });

  test('a scheduled medicine needs at least one time of day', async () => {
    const r = await api('POST', '/medications', {
      token: fam.token,
      body: { memberId: m._id, medicineName: 'X', dosage: '1', frequency: 'Once daily', timingSlots: [] },
    });
    assert.equal(r.status, 400);
  });

  test("today's schedule, dose logging and stock", async () => {
    const med = (
      await api('POST', '/medications', {
        token: fam.token,
        body: {
          memberId: m._id,
          medicineName: 'Metformin',
          dosage: '500 mg',
          frequency: 'Twice daily',
          timingSlots: [{ slot: 'Morning', time: '08:00' }, { slot: 'Night', time: '20:00' }],
          stockLeft: 3,
        },
      })
    ).data.medication;
    await api('POST', '/medications', {
      token: fam.token,
      body: { memberId: m._id, medicineName: 'Paracetamol', dosage: '650 mg', frequency: 'As needed (SOS)' },
    });

    let sch = await api('GET', `/medications/schedule/today?date=${today()}`, { token: fam.token });
    assert.equal(sch.status, 200);
    assert.equal(sch.data.schedule.length, 2, 'SOS medicines are not scheduled');

    const log = (status) =>
      api('POST', `/medications/${med._id}/log`, { token: fam.token, body: { date: today(), timeSlot: 'Morning', status } });

    assert.equal((await log('taken')).data.medication.stockLeft, 2);
    assert.equal((await log('taken')).data.medication.stockLeft, 2, 'taking the same dose twice counts once');
    const missed = await log('missed');
    assert.equal(missed.data.medication.stockLeft, 3, 'undoing a taken dose restores stock');
    assert.equal(missed.data.medication.logs.filter((l) => l.date === today() && l.timeSlot === 'Morning').length, 1);

    assert.equal((await api('POST', `/medications/${med._id}/log`, { token: fam.token, body: { timeSlot: 'Noon' } })).status, 400);
    assert.equal((await log('eaten')).status, 400);

    sch = await api('GET', `/medications/schedule/today?date=${today()}`, { token: fam.token });
    assert.equal(sch.data.schedule.find((d) => d.slot === 'Morning').status, 'missed');

    // Undo: a dose marked by mistake goes back to waiting, and stock is restored.
    assert.equal((await log('taken')).data.medication.stockLeft, 2);
    const undone = await log('pending');
    assert.equal(undone.status, 200);
    assert.equal(undone.data.medication.stockLeft, 3, 'undoing a taken dose restores stock');
    assert.equal(undone.data.medication.logs.filter((l) => l.date === today() && l.timeSlot === 'Morning').length, 0);
    sch = await api('GET', `/medications/schedule/today?date=${today()}`, { token: fam.token });
    assert.equal(sch.data.schedule.find((d) => d.slot === 'Morning').status, 'pending');
  });

  test('paused medicines drop out of the schedule', async () => {
    const med = (
      await api('POST', '/medications', {
        token: fam.token,
        body: { memberId: m._id, medicineName: 'Vitamin D', dosage: '1 tab', frequency: 'Once daily', timingSlots: [{ slot: 'Afternoon' }] },
      })
    ).data.medication;
    await api('PUT', `/medications/${med._id}`, { token: fam.token, body: { isActive: false } });
    const sch = await api('GET', `/medications/schedule/today?date=${today()}`, { token: fam.token });
    assert.ok(!sch.data.schedule.some((d) => String(d.medicationId) === String(med._id)));
  });
});

describe('documents', () => {
  test('upload rules and delete removes the file', async () => {
    const fam = await registerFamily();
    const m = await addMember(fam.token);
    const exe = await uploadDoc(fam.token, m._id, { filename: 'virus.exe', type: 'application/octet-stream', bytes: Buffer.from('MZ') });
    assert.equal(exe.status, 400);
    const badCat = await uploadDoc(fam.token, m._id, { category: 'Selfies' });
    assert.equal(badCat.status, 400);

    const up = await uploadDoc(fam.token, m._id, { category: 'Lab Report', title: 'CBC' });
    assert.equal(up.status, 201);
    const file = uploadPath(up.data.document.fileUrl);
    assert.ok(fs.existsSync(file));
    assert.equal((await api('DELETE', `/documents/${up.data.document._id}`, { token: fam.token })).status, 200);
    assert.ok(!fs.existsSync(file), 'deleting a document removes its file');
  });
});

describe('doctor sharing', () => {
  let fam;
  let other;
  let doctor;
  let stranger;
  let m;
  let rx;
  let lab;

  before(async () => {
    fam = await registerFamily('Sharing Family');
    other = await registerFamily('Other Family');
    doctor = await registerDoctor('Dr. Account Holder');
    stranger = await registerDoctor('Dr. Stranger');
    m = await addMember(fam.token);
    await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'allergy', title: 'Sulfa', severity: 'High' } });
    await api('POST', '/medications', {
      token: fam.token,
      body: { memberId: m._id, medicineName: 'Atorvastatin', dosage: '10 mg', frequency: 'Once daily', timingSlots: [{ slot: 'Night' }] },
    });
    rx = (await uploadDoc(fam.token, m._id, { category: 'Prescription', title: 'Cardio Rx' })).data.document;
    lab = (await uploadDoc(fam.token, m._id, { category: 'Lab Report', title: 'Lipid profile' })).data.document;
  });

  const share = (body, token = fam.token) =>
    api('POST', '/shares', { token, body: { memberId: m._id, validityHours: 24, ...body } });

  test('input validation', async () => {
    assert.equal((await share({ doctorName: '', permittedCategories: ['allergies'] })).status, 400);
    assert.equal((await share({ doctorName: 'Dr. X', doctorEmail: 'not-an-email', permittedCategories: ['allergies'] })).status, 400);
    assert.equal((await share({ doctorName: 'Dr. X', permittedCategories: ['everything'] })).status, 400);
    assert.equal((await share({ doctorName: 'Dr. X', permittedCategories: ['allergies'], permittedDocuments: ['507f1f77bcf86cd799439011'] })).status, 403);
  });

  test('doctor without an account: link works at once and shows only what was shared', async () => {
    const r = await share({ doctorName: 'Dr. Outside', permittedCategories: ['allergies', 'prescriptions'], permittedDocuments: [rx._id] });
    assert.equal(r.status, 201);
    assert.equal(r.data.doctorHasAccount, false);
    assert.equal(r.data.grant.status, 'active');
    const token = r.data.grant.accessToken;

    const portal = await api('GET', `/shares/doctor/${token}`);
    assert.equal(portal.status, 200);
    const { categories, grantInfo } = portal.data.data;
    assert.equal(categories.allergies.length, 1);
    assert.equal(categories.medications, undefined, 'medicines were not shared');
    assert.deepEqual(categories.documents.map((d) => d.title), ['Cardio Rx']);
    assert.ok(categories.documents.every((d) => d.fileUrl === undefined), 'no raw file URLs');
    assert.equal(grantInfo.accessPasscode, undefined);

    assert.equal((await raw(`/api/shares/doctor/${token}/documents/${rx._id}/file`)).status, 200);
    assert.equal((await raw(`/api/shares/doctor/${token}/documents/${lab._id}/file`)).status, 404);
    assert.equal((await raw(`/api/shares/doctor/not-a-real-token-123/documents/${rx._id}/file`)).status, 404);

    await api('PUT', `/shares/${r.data.grant._id}/revoke`, { token: fam.token });
    assert.equal((await api('GET', `/shares/doctor/${token}`)).status, 403);
    assert.equal((await raw(`/api/shares/doctor/${token}/documents/${rx._id}/file`)).status, 403);
  });

  test('doctor with an account: pending until accepted, then notes reach the family', async () => {
    const r = await share({ doctorName: 'Dr. Account Holder', doctorEmail: doctor.email.toUpperCase(), permittedCategories: ['medications'], chiefComplaint: 'Chest pain' });
    assert.equal(r.status, 201);
    assert.equal(r.data.doctorHasAccount, true);
    assert.equal(r.data.grant.status, 'pending');
    const id = r.data.grant._id;
    const token = r.data.grant.accessToken;

    assert.equal((await api('GET', `/shares/doctor/${token}`)).status, 403, 'pending link must not open');

    const list = await api('GET', '/shares/doctor/all-requests', { token: doctor.token });
    assert.equal(list.status, 200);
    const req = list.data.requests.find((x) => x._id === id);
    assert.ok(req, 'request appears in the doctor dashboard');
    assert.equal(req.accessPasscode, undefined);

    const strangerList = await api('GET', '/shares/doctor/all-requests', { token: stranger.token });
    assert.ok(!strangerList.data.requests.some((x) => x._id === id), 'other doctors do not see it');
    assert.equal((await api('PUT', `/shares/${id}/respond`, { token: stranger.token, body: { action: 'accept' } })).status, 404);
    assert.equal((await api('GET', '/shares/doctor/all-requests', { token: fam.token })).status, 403);

    assert.equal((await api('POST', `/shares/${id}/comment`, { token: doctor.token, body: { comment: 'Too early' } })).status, 403);
    const accepted = await api('PUT', `/shares/${id}/respond`, { token: doctor.token, body: { action: 'accept' } });
    assert.equal(accepted.status, 200);
    assert.ok(accepted.data.grant.respondedAt);
    assert.equal((await api('GET', `/shares/doctor/${token}`)).status, 200);

    assert.equal((await api('POST', `/shares/${id}/comment`, { token: stranger.token, body: { comment: 'x' } })).status, 404);
    assert.equal((await api('POST', `/shares/${id}/comment`, { token: doctor.token, body: { comment: '  ' } })).status, 400);
    assert.equal((await api('POST', `/shares/${id}/comment`, { token: doctor.token, body: { comment: 'Get an ECG' } })).status, 200);
    const famView = await api('GET', '/shares', { token: fam.token });
    assert.equal(famView.data.grants.find((g) => g._id === id).doctorNotes[0].comment, 'Get an ECG');

    assert.equal((await api('PUT', `/shares/${id}/revoke`, { token: other.token })).status, 403);
    assert.equal((await api('PUT', `/shares/${id}/revoke`, { token: fam.token })).status, 200);
    assert.equal((await api('PUT', `/shares/${id}/respond`, { token: doctor.token, body: { action: 'accept' } })).status, 409, 'revoked cannot be re-activated');
  });

  test('doctor declines with a reason the family can see', async () => {
    const r = await share({ doctorName: 'Dr. Account Holder', doctorEmail: doctor.email, permittedCategories: ['allergies'] });
    const id = r.data.grant._id;
    const d = await api('PUT', `/shares/${id}/respond`, {
      token: doctor.token,
      body: { action: 'reject', rejectionReason: 'Needs a dermatologist', referralDoctor: 'Dr. Skin' },
    });
    assert.equal(d.status, 200);
    const g = (await api('GET', '/shares', { token: fam.token })).data.grants.find((x) => x._id === id);
    assert.equal(g.status, 'rejected');
    assert.equal(g.rejectionReason, 'Needs a dermatologist');
    assert.equal(g.referralDoctor, 'Dr. Skin');
    assert.equal((await api('GET', `/shares/doctor/${r.data.grant.accessToken}`)).status, 403);
  });

  test('an accepted doctor can open granted documents through the API, not others', async () => {
    const r = await share({ doctorName: 'Dr. Account Holder', doctorEmail: doctor.email, permittedCategories: ['prescriptions'] });
    await api('PUT', `/shares/${r.data.grant._id}/respond`, { token: doctor.token, body: { action: 'accept' } });
    assert.equal((await raw(`/api/documents/${rx._id}/file`, doctor.token)).status, 200);
    assert.equal((await raw(`/api/documents/${lab._id}/file`, doctor.token)).status, 403);
    assert.equal((await raw(`/api/documents/${rx._id}/file`, stranger.token)).status, 403);
  });
});

describe('emergency profile', () => {
  test('public page shows life-saving info only, and can be turned off', async () => {
    const fam = await registerFamily();
    const m = await addMember(fam.token, {
      insuranceInfo: { provider: 'SecretCo', policyNumber: 'POL-123' },
      emergencyContact: { name: 'Son', phone: '+91 90000 00000', relation: 'Son' },
    });
    await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'allergy', title: 'Peanuts', severity: 'Critical', notes: 'EpiPen in bag' } });

    const pub = await api('GET', `/emergency/${m.emergencyCode}`);
    assert.equal(pub.status, 200);
    const p = pub.data.emergencyProfile;
    assert.equal(p.bloodGroup, 'B+');
    assert.equal(p.criticalAllergies[0].title, 'Peanuts');
    assert.equal(p.insuranceInfo, undefined, 'insurance is not public');
    assert.ok(!JSON.stringify(p).includes('POL-123'));
    assert.equal(p.criticalAllergies[0].familyId, undefined, 'internal ids are not public');

    assert.equal((await api('GET', '/emergency/EMG-DOESNOTEXIST')).status, 404);
    await api('PUT', `/members/${m._id}`, { token: fam.token, body: { isEmergencyEnabled: false } });
    assert.equal((await api('GET', `/emergency/${m.emergencyCode}`)).status, 403);
  });
});

describe('deleting a member', () => {
  test('removes records, medicines, documents, files and shares', async () => {
    const fam = await registerFamily();
    const m = await addMember(fam.token);
    await api('POST', '/records', { token: fam.token, body: { memberId: m._id, type: 'allergy', title: 'Dust' } });
    await api('POST', '/medications', {
      token: fam.token,
      body: { memberId: m._id, medicineName: 'Cetirizine', dosage: '10 mg', frequency: 'Once daily', timingSlots: [{ slot: 'Night' }] },
    });
    const up = await uploadDoc(fam.token, m._id, { category: 'Lab Report' });
    const file = uploadPath(up.data.document.fileUrl);
    const sh = await api('POST', '/shares', {
      token: fam.token,
      body: { memberId: m._id, doctorName: 'Dr. Link', permittedCategories: ['lab_reports'], validityHours: 2 },
    });
    const token = sh.data.grant.accessToken;

    assert.equal((await api('DELETE', `/members/${m._id}`, { token: fam.token })).status, 200);
    assert.equal((await api('GET', `/members/${m._id}`, { token: fam.token })).status, 404);
    assert.ok(!fs.existsSync(file), 'file removed');
    assert.equal((await api('GET', `/shares/doctor/${token}`)).status, 404, 'share link dead');
    for (const [url, key] of [['/records', 'records'], ['/medications', 'medications'], ['/documents', 'documents'], ['/shares', 'grants']]) {
      const list = (await api('GET', url, { token: fam.token })).data[key];
      assert.ok(!list.some((x) => String(x.memberId?._id || x.memberId) === m._id), `${url} still has data`);
    }
  });
});

describe('account security', () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  test('passwords shorter than 8 characters are refused', async () => {
    const r = await api('POST', '/auth/register', { body: { name: 'Short', email: email('short'), password: 'abc1234' } });
    assert.equal(r.status, 400);
  });

  test('changing the password signs out old sessions and keeps the new one', async () => {
    const mail = email('change');
    const reg = await api('POST', '/auth/register', { body: { name: 'Changer', email: mail, password: 'password123' } });
    const oldToken = reg.data.token;
    await sleep(1100); // tokens carry whole seconds
    assert.equal((await api('PUT', '/auth/password', { token: oldToken, body: { currentPassword: 'wrong-pass', newPassword: 'newpassword1' } })).status, 400);
    const changed = await api('PUT', '/auth/password', { token: oldToken, body: { currentPassword: 'password123', newPassword: 'newpassword1' } });
    assert.equal(changed.status, 200);
    assert.equal((await api('GET', '/auth/me', { token: oldToken })).status, 401, 'old session ends');
    assert.equal((await api('GET', '/auth/me', { token: changed.data.token })).status, 200, 'new session works');
    assert.equal((await api('POST', '/auth/login', { body: { email: mail, password: 'newpassword1' } })).status, 200);
  });

  test('sign out everywhere ends the current session', async () => {
    const fam = await registerFamily('Everywhere');
    assert.equal((await api('POST', '/auth/logout-all', { token: fam.token })).status, 200);
    assert.equal((await api('GET', '/auth/me', { token: fam.token })).status, 401);
  });

  test('password reset: one-time link, same answer for unknown emails', async () => {
    const mail = email('reset');
    await api('POST', '/auth/register', { body: { name: 'Resetter', email: mail, password: 'password123' } });
    const unknown = await api('POST', '/auth/forgot-password', { body: { email: email('nobody') } });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.data.devResetUrl, undefined);

    const asked = await api('POST', '/auth/forgot-password', { body: { email: mail.toUpperCase() } });
    assert.equal(asked.status, 200);
    assert.equal(asked.data.message, unknown.data.message, 'same message either way');
    const token = asked.data.devResetUrl.split('/reset-password/')[1];

    assert.equal((await api('POST', '/auth/reset-password', { body: { token: 'x'.repeat(64), password: 'brandnew123' } })).status, 400);
    const done = await api('POST', '/auth/reset-password', { body: { token, password: 'brandnew123' } });
    assert.equal(done.status, 200);
    assert.ok(done.data.token);
    assert.equal((await api('POST', '/auth/reset-password', { body: { token, password: 'again12345' } })).status, 400, 'link works once');
    assert.equal((await api('POST', '/auth/login', { body: { email: mail, password: 'brandnew123' } })).status, 200);
  });

  test('export returns the family data without share secrets', async () => {
    const fam = await registerFamily('Exporter');
    const m = await addMember(fam.token);
    await api('POST', '/shares', { token: fam.token, body: { memberId: m._id, doctorName: 'Dr. X', validityHours: 24, permittedCategories: ['allergies'] } });
    const r = await api('GET', '/auth/me/export', { token: fam.token });
    assert.equal(r.status, 200);
    assert.ok(r.data.members.some((x) => x._id === m._id));
    assert.equal(r.data.account.password, undefined);
    for (const g of r.data.doctorShares || []) assert.equal(g.accessToken, undefined);
  });

  test('deleting the account removes the family, its data and files', async () => {
    const fam = await registerFamily('Leaver');
    const m = await addMember(fam.token);
    const up = await uploadDoc(fam.token, m._id);
    const file = uploadPath(up.data.document.fileUrl);
    assert.ok(fs.existsSync(file));
    assert.equal((await api('DELETE', '/auth/me', { token: fam.token, body: { password: 'wrong-pass' } })).status, 400);
    assert.equal((await api('DELETE', '/auth/me', { token: fam.token, body: { password: 'password123' } })).status, 200);
    assert.equal((await api('GET', '/auth/me', { token: fam.token })).status, 401);
    assert.equal(fs.existsSync(file), false, 'uploaded file deleted');
    assert.equal(await mongoose.connection.collection('members').countDocuments({ _id: new mongoose.Types.ObjectId(m._id) }), 0);
  });

  test('emergency codes are long and random, and can be replaced', async () => {
    const fam = await registerFamily('Coder');
    const m = await addMember(fam.token);
    assert.match(m.emergencyCode, /^EMG-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
    const r = await api('POST', `/members/${m._id}/emergency-code`, { token: fam.token });
    assert.equal(r.status, 200);
    assert.notEqual(r.data.member.emergencyCode, m.emergencyCode);
    assert.equal((await api('GET', `/emergency/${m.emergencyCode}`)).status, 404, 'old code stops working');
    assert.equal((await api('GET', `/emergency/${r.data.member.emergencyCode}`)).status, 200);
    const other = await registerFamily('Other');
    assert.equal((await api('POST', `/members/${m._id}/emergency-code`, { token: other.token })).status, 403);
  });
});
