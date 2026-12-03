const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Family = require('../models/Family');

// Dev-only fallback secret. In production a real JWT_SECRET is mandatory.
const DEV_JWT_SECRET = 'carecircle_dev_only_jwt_secret';
const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return DEV_JWT_SECRET;
};

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route, token missing',
    });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = await User.findById(decoded.id).select('-password +tokensValidAfter');
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists',
      });
    }
    // Signed out everywhere, or the password changed after this token was issued.
    if (req.user.tokensValidAfter && decoded.iat < Math.floor(req.user.tokensValidAfter.getTime() / 1000)) {
      return res.status(401).json({ success: false, message: 'Your session has ended. Please sign in again.' });
    }

    // Attach family ID for tenancy isolation
    if (req.user.role === 'family_owner' || req.user.role === 'member') {
      const family = await Family.findOne({ ownerId: req.user._id });
      if (family) {
        req.userFamilyId = family._id;
      }
    }

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token invalid or expired',
    });
  }
};

// Family-data routes: only accounts that own a family may use them.
// Fails closed: doctors and accounts without a family get 403.
const requireFamily = (req, res, next) => {
  if (!req.userFamilyId) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: this resource is only available to family accounts',
    });
  }
  next();
};

const requireDoctor = (req, res, next) => {
  if (!req.user || req.user.role !== 'doctor') {
    return res.status(403).json({ success: false, message: 'Forbidden: doctor account required' });
  }
  next();
};

// True only when the record's familyId matches the requester's family.
const isSameFamily = (req, familyId) =>
  Boolean(req.userFamilyId && familyId && familyId.toString() === req.userFamilyId.toString());

module.exports = { protect, requireFamily, requireDoctor, isSameFamily, getJwtSecret };
