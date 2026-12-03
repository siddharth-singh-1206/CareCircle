const express = require('express');
const router = express.Router();
const AccessGrant = require('../models/AccessGrant');
const Member = require('../models/Member');
const Family = require('../models/Family');
const HealthRecord = require('../models/HealthRecord');
const Medication = require('../models/Medication');
const Document = require('../models/Document');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const User = require('../models/User');
const { protect, requireFamily, requireDoctor, isSameFamily } = require('../middleware/auth');

// @route   POST /api/shares
// @desc    Create a new time-bound, category-specific doctor access grant or patient consultation request
router.post('/', protect, requireFamily, async (req, res) => {
  try {
    const { 
      memberId, 
      doctorName, 
      doctorEmail, 
      permittedCategories, 
      permittedDocuments,
      chiefComplaint,
      urgency,
      validityHours 
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(memberId)) {
      return res.status(400).json({ success: false, message: 'Invalid memberId format' });
    }
    const member = await Member.findById(memberId);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot share another family\'s member' });
    }

    // Every explicitly shared document must belong to this member.
    const docIds = Array.isArray(permittedDocuments) ? permittedDocuments : [];
    if (docIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ success: false, message: 'Invalid document id in permittedDocuments' });
    }
    if (docIds.length > 0) {
      const ownedCount = await Document.countDocuments({ _id: { $in: docIds }, memberId: member._id });
      if (ownedCount !== new Set(docIds.map(String)).size) {
        return res.status(403).json({ success: false, message: 'Forbidden: permittedDocuments must belong to this member' });
      }
    }

    if (typeof doctorName !== 'string' || !doctorName.trim()) {
      return res.status(400).json({ success: false, message: "Please enter the doctor's name" });
    }
    const email = typeof doctorEmail === 'string' ? doctorEmail.trim().toLowerCase() : '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Doctor email is not valid' });
    }
    const allowedCats = AccessGrant.schema.path('permittedCategories').caster.enumValues;
    const cats = Array.isArray(permittedCategories) ? permittedCategories.filter((c) => allowedCats.includes(c)) : [];
    if (cats.length === 0) {
      return res.status(400).json({ success: false, message: 'Choose at least one type of information to share' });
    }

    // Validity: 1 hour to 30 days.
    const hours = Math.min(Math.max(Number(validityHours) || 48, 1), 720);
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    // A doctor with a CareCircle account accepts in their dashboard (pending).
    // Any other doctor gets a private link that works right away (active).
    const doctorAccount = email ? await User.findOne({ email, role: 'doctor' }).select('_id') : null;

    const { token, passcode } = AccessGrant.generateAccessCredentials();

    const grant = await AccessGrant.create({
      familyId: member.familyId,
      memberId,
      grantedBy: req.user._id,
      doctorName: doctorName.trim(),
      doctorEmail: email,
      accessToken: token,
      accessPasscode: passcode,
      permittedCategories: cats.includes('overview') ? cats : ['overview', ...cats],
      permittedDocuments: docIds,
      chiefComplaint: typeof chiefComplaint === 'string' ? chiefComplaint.trim().slice(0, 2000) : '',
      urgency: ['routine', 'urgent', 'follow_up'].includes(urgency) ? urgency : 'routine',
      expiresAt,
      status: doctorAccount ? 'pending' : 'active',
    });

    res.status(201).json({
      success: true,
      grant,
      shareUrl: `/doctor-access/${token}`,
      doctorHasAccount: Boolean(doctorAccount),
      message: doctorAccount
        ? 'Request sent. The doctor will see it in their CareCircle dashboard.'
        : 'Access link created. Send it to the doctor.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/shares
// @desc    List all access grants created by this family
router.get('/', protect, async (req, res) => {
  try {
    const family = await Family.findOne({ ownerId: req.user._id });
    if (!family) {
      return res.status(200).json({ success: true, grants: [] });
    }

    const grants = await AccessGrant.find({ familyId: family._id })
      .populate('memberId', 'fullName relation bloodGroup')
      .sort({ createdAt: -1 });

    // Mark expired grants dynamically
    const now = new Date();
    grants.forEach((g) => {
      if (g.status === 'active' && g.expiresAt < now) {
        g.status = 'expired';
      }
    });

    res.status(200).json({ success: true, grants });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/shares/:id/revoke
// @desc    Instantly revoke access for a doctor grant
router.put('/:id/revoke', protect, async (req, res) => {
  try {
    const grant = await AccessGrant.findById(req.params.id);
    if (!grant) {
      return res.status(404).json({ success: false, message: 'Access grant not found' });
    }

    // Tenancy check: Ensure grant was created by this family
    if (!isSameFamily(req, grant.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot revoke another family\'s grant' });
    }

    grant.status = 'revoked';
    await grant.save();

    res.status(200).json({ success: true, message: 'Access revoked successfully', grant });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/shares/doctor/all-requests
// @desc    List all patient consultation requests for the logged-in doctor
// NOTE: must be registered before '/doctor/:token', or Express treats
// 'all-requests' as a token.
router.get('/doctor/all-requests', protect, requireDoctor, async (req, res) => {
  try {
    const query = {
      ...AccessGrant.doctorMatch(req.user),
      status: { $in: ['pending', 'active', 'rejected'] },
    };

    const requests = await AccessGrant.find(query)
      .select('-accessPasscode -accessLog')
      .populate('memberId', 'fullName relation gender dateOfBirth bloodGroup')
      .populate('permittedDocuments', 'title category recordDate')
      .populate('grantedBy', 'name email phone')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Loads a grant only if it is addressed to the requesting doctor.
const findGrantForDoctor = (grantId, user) => {
  if (!mongoose.Types.ObjectId.isValid(grantId)) return null;
  return AccessGrant.findOne({ _id: grantId, ...AccessGrant.doctorMatch(user) });
};


// Resolve a share-link token to an active, unexpired grant, or an error to send.
const loadActiveGrantByToken = async (token) => {
  if (typeof token !== 'string' || token.length < 10) {
    return { error: [404, 'Invalid access link'] };
  }
  const grant = await AccessGrant.findOne({ accessToken: token })
    .populate('memberId')
    .populate('grantedBy', 'name');
  if (!grant || !grant.memberId) return { error: [404, 'Invalid access link'] };
  if (grant.status === 'revoked') return { error: [403, 'Access has been revoked by the family'] };
  if (grant.status === 'rejected') return { error: [403, 'Access request was declined'] };
  if (grant.status === 'pending') return { error: [403, 'Access grant is pending acceptance'] };
  if (grant.status === 'expired' || new Date() > grant.expiresAt) {
    if (grant.status !== 'expired') {
      grant.status = 'expired';
      await grant.save();
    }
    return { error: [403, 'Access grant has expired'] };
  }
  return { grant };
};

const docCategoriesFor = (permitted) => {
  const cats = [];
  if (permitted.includes('prescriptions')) cats.push('Prescription');
  if (permitted.includes('lab_reports')) cats.push('Lab Report', 'Scan/X-Ray');
  return cats;
};

// Documents a grant exposes: permitted categories, narrowed to chosen documents if any.
const grantDocumentFilter = (grant) => {
  const filter = { memberId: grant.memberId._id, category: { $in: docCategoriesFor(grant.permittedCategories) } };
  if (Array.isArray(grant.permittedDocuments) && grant.permittedDocuments.length > 0) {
    filter._id = { $in: grant.permittedDocuments };
  }
  return filter;
};

// @route   GET /api/shares/doctor/:token
// @desc    Public/Doctor portal access: strictly returns only permitted categories
router.get('/doctor/:token', async (req, res) => {
  try {
    const { grant, error } = await loadActiveGrantByToken(req.params.token);
    if (error) return res.status(error[0]).json({ success: false, message: error[1] });

    // Log the doctor visit
    grant.accessLog.push({
      accessedAt: new Date(),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    await grant.save();

    const member = grant.memberId;
    const permitted = grant.permittedCategories;
    const responsePayload = {
      grantInfo: {
        id: grant._id,
        doctorName: grant.doctorName,
        doctorEmail: grant.doctorEmail,
        expiresAt: grant.expiresAt,
        permittedCategories: permitted,
        grantedBy: grant.grantedBy ? grant.grantedBy.name : 'Family Owner',
        chiefComplaint: grant.chiefComplaint,
        urgency: grant.urgency,
        doctorNotes: grant.doctorNotes,
      },
      patient: {
        fullName: member.fullName,
        relation: member.relation,
        gender: member.gender,
        dateOfBirth: member.dateOfBirth,
        bloodGroup: member.bloodGroup,
        emergencyContact: member.emergencyContact,
        primaryDoctor: member.primaryDoctor,
      },
      categories: {},
    };

    const promises = [];

    // Filter data strictly by permitted categories
    if (permitted.includes('medications')) {
      promises.push(
        Medication.find({ memberId: member._id, isActive: true }).then((meds) => {
          responsePayload.categories.medications = meds;
        })
      );
    }

    if (permitted.includes('allergies')) {
      promises.push(
        HealthRecord.find({ memberId: member._id, type: 'allergy' }).then((allergies) => {
          responsePayload.categories.allergies = allergies;
        })
      );
    }

    if (permitted.includes('chronic_conditions')) {
      promises.push(
        HealthRecord.find({ memberId: member._id, type: 'chronic_condition' }).then((conditions) => {
          responsePayload.categories.chronic_conditions = conditions;
        })
      );
    }

    if (permitted.includes('vitals')) {
      promises.push(
        HealthRecord.find({ memberId: member._id, type: 'vital' }).sort({ createdAt: -1 }).limit(10).then((vitals) => {
          responsePayload.categories.vitals = vitals;
        })
      );
    }

    if (permitted.includes('vaccinations')) {
      promises.push(
        HealthRecord.find({ memberId: member._id, type: 'vaccination' }).then((vaccines) => {
          responsePayload.categories.vaccinations = vaccines;
        })
      );
    }

    if (docCategoriesFor(permitted).length > 0) {
      promises.push(
        Document.find(grantDocumentFilter(grant))
          .select('title category doctorOrLab recordDate notes fileType fileName')
          .sort({ recordDate: -1 })
          .then((docs) => {
            responsePayload.categories.documents = docs;
          })
      );
    }

    await Promise.all(promises);

    res.status(200).json({ success: true, data: responsePayload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/shares/doctor/:token/documents/:docId/file
// @desc    Open a shared document through the share link (no account needed)
router.get('/doctor/:token/documents/:docId/file', async (req, res) => {
  try {
    const { grant, error } = await loadActiveGrantByToken(req.params.token);
    if (error) return res.status(error[0]).json({ success: false, message: error[1] });
    if (!mongoose.Types.ObjectId.isValid(req.params.docId)) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const doc = await Document.findOne({ ...grantDocumentFilter(grant), _id: req.params.docId });
    // Intersect with permittedDocuments: the filter above may already constrain _id.
    if (!doc || (grant.permittedDocuments?.length && !grant.permittedDocuments.some((id) => String(id) === String(doc._id)))) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (doc.fileUrl && doc.fileUrl.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, '../../uploads', path.basename(doc.fileUrl));
      if (fs.existsSync(filePath)) return res.sendFile(filePath);
    }
    return res.status(404).json({ success: false, message: 'File is no longer available' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/shares/:id/respond
// @desc    Doctor accepts or rejects a patient consultation request
router.put('/:id/respond', protect, requireDoctor, async (req, res) => {
  try {
    const { action, rejectionReason, referralDoctor } = req.body; // action: 'accept' | 'reject'
    const grant = await findGrantForDoctor(req.params.id, req.user);

    if (!grant) {
      return res.status(404).json({ success: false, message: 'Consultation request not found' });
    }

    // A revoked or expired grant cannot be re-activated by the doctor.
    if (grant.status === 'revoked' || grant.status === 'expired' || new Date() > grant.expiresAt) {
      return res.status(409).json({ success: false, message: `Request can no longer be answered (status: ${grant.status})` });
    }

    if (action === 'accept') {
      grant.status = 'active';
      grant.rejectionReason = '';
      grant.referralDoctor = '';
    } else if (action === 'reject') {
      grant.status = 'rejected';
      grant.rejectionReason = rejectionReason || 'Specialty mismatch or clinic capacity reached';
      grant.referralDoctor = referralDoctor || '';
    } else {
      return res.status(400).json({ success: false, message: 'Invalid action' });
    }

    grant.respondedAt = new Date();
    await grant.save();
    res.status(200).json({ success: true, grant, message: `Request ${action === 'accept' ? 'accepted' : 'declined'} successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/shares/:id/comment
// @desc    Doctor appends clinical consultation advice / comments
router.post('/:id/comment', protect, requireDoctor, async (req, res) => {
  try {
    const { comment } = req.body;
    if (!comment || !comment.trim()) {
      return res.status(400).json({ success: false, message: 'Comment text required' });
    }

    const grant = await findGrantForDoctor(req.params.id, req.user);
    if (!grant) {
      return res.status(404).json({ success: false, message: 'Consultation grant not found' });
    }
    if (grant.status !== 'active' || new Date() > grant.expiresAt) {
      return res.status(403).json({ success: false, message: 'Notes can only be added to an active consultation' });
    }

    const doctorName = req.user.name;
    grant.doctorNotes.push({
      comment: comment.trim(),
      doctorName,
      createdAt: new Date(),
    });

    await grant.save();
    res.status(200).json({ success: true, doctorNotes: grant.doctorNotes, message: 'Clinical note added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
