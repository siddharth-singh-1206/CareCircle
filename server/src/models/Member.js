const crypto = require('crypto');
const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
  familyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Family',
    required: true,
  },
  fullName: {
    type: String,
    required: [true, 'Please provide member full name'],
    trim: true,
  },
  dateOfBirth: {
    type: Date,
  },
  gender: {
    type: String,
    enum: ['Male', 'Female', 'Other'],
    default: 'Male',
  },
  relation: {
    type: String,
    required: [true, 'Please specify relation to Family Owner (e.g. Self, Father, Mother, Child)'],
    trim: true,
  },
  bloodGroup: {
    type: String,
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
    default: 'Unknown',
  },
  avatar: {
    type: String,
    default: '',
  },
  emergencyContact: {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    relation: { type: String, default: '' },
  },
  primaryDoctor: {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    hospital: { type: String, default: '' },
  },
  insuranceInfo: {
    provider: { type: String, default: '' },
    policyNumber: { type: String, default: '' },
    validTill: { type: Date },
  },
  isEmergencyEnabled: {
    type: Boolean,
    default: true,
  },
  emergencyCode: {
    type: String,
    unique: true,
    sparse: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// The emergency page is public, so its code must not be guessable: 10
// characters from a secure random source (about 50 bits), without look-alike
// characters (0/O, 1/I/L) so it can be read out or typed from a card.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newEmergencyCode = () => {
  let s = '';
  for (let i = 0; i < 10; i += 1) s += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return `EMG-${s.slice(0, 5)}-${s.slice(5)}`;
};

memberSchema.pre('save', function (next) {
  if (!this.emergencyCode) this.emergencyCode = newEmergencyCode();
  next();
});

memberSchema.statics.newEmergencyCode = newEmergencyCode;

module.exports = mongoose.model('Member', memberSchema);
