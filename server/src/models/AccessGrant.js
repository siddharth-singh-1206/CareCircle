const mongoose = require('mongoose');
const crypto = require('crypto');

const accessGrantSchema = new mongoose.Schema({
  familyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Family',
    required: true,
  },
  memberId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Member',
    required: true,
  },
  grantedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  doctorName: {
    type: String,
    required: [true, 'Please provide doctor or clinic name'],
    trim: true,
  },
  doctorEmail: {
    type: String,
    trim: true,
    lowercase: true,
  },
  accessToken: {
    type: String,
    unique: true,
    required: true,
  },
  accessPasscode: {
    type: String, // 4 to 6 digit quick PIN or passcode
  },
  // Granular categories authorized by Family Owner
  permittedCategories: [{
    type: String,
    enum: [
      'overview',        // basic info, blood group, emergency contacts
      'medications',     // ongoing meds and schedule
      'allergies',       // critical & non-critical allergies
      'chronic_conditions', // diabetes, hypertension, asthma, etc.
      'prescriptions',   // prescription documents
      'lab_reports',     // lab tests, blood work
      'vaccinations',    // vaccine history
      'vitals'           // BP, sugar, pulse
    ],
    default: ['overview', 'medications', 'allergies', 'prescriptions'],
  }],
  // Selective Document Privacy: only specific documents authorized by family
  permittedDocuments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
  }],
  // Patient Chief Complaint: what happened and symptoms
  chiefComplaint: {
    type: String,
    trim: true,
    default: '',
  },
  urgency: {
    type: String,
    enum: ['routine', 'urgent', 'follow_up'],
    default: 'routine',
  },
  // If doctor rejects request
  respondedAt: {
    type: Date,
  },
  rejectionReason: {
    type: String,
    trim: true,
    default: '',
  },
  // Doctor recommendation / specialist referral if rejected
  referralDoctor: {
    type: String,
    trim: true,
    default: '',
  },
  // Interactive consultation comments left by attending doctor
  doctorNotes: [{
    comment: { type: String, required: true },
    doctorName: { type: String, default: 'Attending Physician' },
    createdAt: { type: Date, default: Date.now },
  }],
  validFrom: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'active', 'rejected', 'revoked', 'expired'],
    default: 'pending',
  },
  accessLog: [{
    accessedAt: { type: Date, default: Date.now },
    ipAddress: String,
    userAgent: String,
  }],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Helper static method to create unique token and passcode
accessGrantSchema.statics.generateAccessCredentials = function () {
  const token = crypto.randomBytes(24).toString('hex');
  const passcode = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit PIN
  return { token, passcode };
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Query fragment selecting grants addressed to this doctor user.
 * Grants with a doctorEmail match on email only; grants created without an
 * email fall back to an anchored, escaped name match.
 */
accessGrantSchema.statics.doctorMatch = function (user) {
  const clauses = [];
  if (user && user.email) {
    clauses.push({ doctorEmail: user.email.toLowerCase() });
  }
  const bareName = ((user && user.name) || '').replace(/^Dr\.?\s*/i, '').trim();
  if (bareName) {
    clauses.push({
      doctorEmail: { $in: ['', null] },
      doctorName: new RegExp(`^(Dr\\.?\\s*)?${escapeRegex(bareName)}\\b`, 'i'),
    });
  }
  // No identifying data: match nothing.
  return clauses.length ? { $or: clauses } : { _id: null };
};

// Document categories unlocked by each grant permission.
accessGrantSchema.statics.DOC_CATEGORY_MAP = {
  prescriptions: ['Prescription'],
  lab_reports: ['Lab Report', 'Scan/X-Ray'],
};

module.exports = mongoose.model('AccessGrant', accessGrantSchema);
