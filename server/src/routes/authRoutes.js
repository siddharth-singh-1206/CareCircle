const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Family = require('../models/Family');
const Member = require('../models/Member');
const HealthRecord = require('../models/HealthRecord');
const Medication = require('../models/Medication');
const Document = require('../models/Document');
const AccessGrant = require('../models/AccessGrant');
const { removeUpload } = require('../utils/files');
const { sendMail } = require('../utils/mailer');
const { protect, getJwtSecret } = require('../middleware/auth');
const createRateLimiter = require('../middleware/rateLimiter');

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
});

// Helper to sign JWT token
const sendTokenResponse = (user, statusCode, res) => {
  const token = jwt.sign(
    { id: user._id, role: user.role },
    getJwtSecret(),
    { expiresIn: '30d' }
  );

  res.status(statusCode).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      specialization: user.specialization || '',
      hospital: user.hospital || '',
      registrationNumber: user.registrationNumber || '',
    },
  });
};

// @route   POST /api/auth/register
// @desc    Register Family Owner or Healthcare Professional (Doctor)
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { 
      name, 
      email, 
      password, 
      phone, 
      role, 
      specialization, 
      hospital, 
      registrationNumber,
      familyName, 
      bloodGroup, 
      relation 
    } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string') {
      return res.status(400).json({ success: false, message: 'Please provide name, email and password' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }
    const userExists = await User.findOne({ email: email.trim().toLowerCase() });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists with this email' });
    }

    if (role === 'doctor') {
      // No invented credentials: a doctor must state their own details.
      const missing = ['specialization', 'hospital', 'registrationNumber'].filter(
        (f) => typeof req.body[f] !== 'string' || !req.body[f].trim()
      );
      if (missing.length) {
        return res.status(400).json({ success: false, message: `Please provide: ${missing.join(', ')}` });
      }
      const doctorUser = await User.create({
        name,
        email,
        password,
        phone,
        role: 'doctor',
        specialization: specialization.trim(),
        hospital: hospital.trim(),
        registrationNumber: registrationNumber.trim(),
      });

      return sendTokenResponse(doctorUser, 201, res);
    }

    // Default: Register Family Owner
    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: 'family_owner',
    });

    // Auto-create Family
    const family = await Family.create({
      familyName: familyName || `${name.split(' ')[0]}'s Family`,
      ownerId: user._id,
    });

    // Auto-create 'Self' Member Profile
    const selfMember = await Member.create({
      familyId: family._id,
      fullName: name,
      relation: relation || 'Self',
      bloodGroup: bloodGroup || 'Unknown',
      // Left empty on purpose: the owner adds a real contact (someone other than themselves).
    });

    family.members.push(selfMember._id);
    await family.save();

    sendTokenResponse(user, 201, res);
  } catch (err) {
    res.status(err.name === 'ValidationError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/auth/doctors
// @desc    Get all verified registered doctors with specialty and hospital affiliation
router.get('/doctors', protect, async (req, res) => {
  try {
    const doctors = await User.find({ role: 'doctor' })
      .select('name email specialization hospital registrationNumber')
      .sort({ name: 1 });
    res.status(200).json({ success: true, doctors });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/login
// @desc    Login user & return JWT token (Supports Family Owner and Doctor roles)
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Strings only: blocks query-operator objects like { "$ne": null }.
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/auth/me
// @desc    Get logged in user info with family summary
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    const family = await Family.findOne({ ownerId: user._id }).populate('members');

    res.status(200).json({
      success: true,
      user,
      family,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const MIN_PASSWORD = 8;
const RESET_MINUTES = 30;
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

// Where links in emails point. Production must name its own address; it is
// never taken from the request, so a forged Host header cannot redirect links.
const appUrl = (req) => {
  const configured = process.env.APP_URL || (process.env.CLIENT_URL || '').split(',')[0].trim();
  if (configured) return configured.replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production') return '';
  return req.get('origin') || `${req.protocol}://${req.get('host')}`;
};

// @route   PUT /api/auth/password
// @desc    Change password; every other device is signed out
router.put('/password', protect, authLimiter, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ success: false, message: 'Please provide your current and new password' });
    }
    if (newPassword.length < MIN_PASSWORD) {
      return res.status(400).json({ success: false, message: `New password must be at least ${MIN_PASSWORD} characters` });
    }
    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is not correct' });
    }
    user.password = newPassword;
    user.tokensValidAfter = new Date();
    await user.save();
    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/logout-all
// @desc    End every session of this account, on every device
router.post('/logout-all', protect, async (req, res) => {
  try {
    await User.updateOne({ _id: req.user._id }, { tokensValidAfter: new Date(Date.now() + 1000) });
    res.status(200).json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/forgot-password
// @desc    Email a one-time reset link. The answer is the same whether or not
//          the email has an account, so this cannot be used to find accounts.
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Please enter your email' });
    }
    const reply = { success: true, message: 'If an account uses this email, a reset link is on its way. It works for 30 minutes.' };
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(200).json(reply);

    const base = appUrl(req);
    if (!base) {
      console.error('Password reset requested but APP_URL is not set.');
      return res.status(503).json({ success: false, message: 'Password reset is not available right now. Please contact support.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpires = new Date(Date.now() + RESET_MINUTES * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const link = `${base}/reset-password/${token}`;
    const outcome = await sendMail({
      to: user.email,
      subject: 'Reset your CareCircle password',
      text: `Hello ${user.name},\n\nSomeone asked to reset the password for your CareCircle account. To choose a new password, open this link within ${RESET_MINUTES} minutes:\n\n${link}\n\nIf this wasn't you, ignore this email. Your password stays the same.\n\nCareCircle`,
    });
    if (outcome === 'unavailable') {
      return res.status(503).json({ success: false, message: 'Password reset by email is not set up yet. Please contact support.' });
    }
    // Development without email: hand the link back so it can be tested.
    if (outcome === 'logged') reply.devResetUrl = link;
    res.status(200).json(reply);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/auth/reset-password
// @desc    Set a new password with an emailed token; signs in on success
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { token, password } = req.body;
    if (typeof token !== 'string' || typeof password !== 'string' || token.length < 32) {
      return res.status(400).json({ success: false, message: 'This reset link is not valid.' });
    }
    if (password.length < MIN_PASSWORD) {
      return res.status(400).json({ success: false, message: `Password must be at least ${MIN_PASSWORD} characters` });
    }
    const user = await User.findOne({ resetTokenHash: hashToken(token), resetTokenExpires: { $gt: new Date() } }).select(
      '+resetTokenHash +resetTokenExpires'
    );
    if (!user) {
      return res.status(400).json({ success: false, message: 'This reset link has expired or was already used. Ask for a new one.' });
    }
    user.password = password;
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.tokensValidAfter = new Date();
    await user.save();
    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/auth/me/export
// @desc    Everything stored for this account, as one JSON download
router.get('/me/export', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const data = { exportedAt: new Date().toISOString(), account: user };
    const family = await Family.findOne({ ownerId: user._id });
    if (family) {
      const q = { familyId: family._id };
      const [members, records, medications, documents, shares] = await Promise.all([
        Member.find(q),
        HealthRecord.find(q),
        Medication.find(q),
        Document.find(q),
        AccessGrant.find(q).select('-accessToken -accessPasscode'),
      ]);
      Object.assign(data, { family, members, healthRecords: records, medications, documents, doctorShares: shares });
      data.note = 'Document files are not included; download them from the Documents page.';
    }
    res.setHeader('Content-Disposition', `attachment; filename="carecircle-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.status(200).json(data);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/auth/me
// @desc    Delete the account and, for a family, every record and file in it
router.delete('/me', protect, authLimiter, async (req, res) => {
  try {
    const { password } = req.body || {};
    const user = await User.findById(req.user._id).select('+password');
    if (typeof password !== 'string' || !(await user.matchPassword(password))) {
      return res.status(400).json({ success: false, message: 'Password is not correct' });
    }
    const family = await Family.findOne({ ownerId: user._id });
    if (family) {
      const q = { familyId: family._id };
      const docs = await Document.find(q).select('fileUrl');
      await Promise.all([
        HealthRecord.deleteMany(q),
        Medication.deleteMany(q),
        Document.deleteMany(q),
        AccessGrant.deleteMany(q),
        Member.deleteMany(q),
      ]);
      await Promise.all(docs.map((d) => removeUpload(d.fileUrl)));
      await Family.deleteOne({ _id: family._id });
    }
    await User.deleteOne({ _id: user._id });
    res.status(200).json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
