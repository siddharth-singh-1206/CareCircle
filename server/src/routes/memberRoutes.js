const express = require('express');
const router = express.Router();
const Family = require('../models/Family');
const Member = require('../models/Member');
const HealthRecord = require('../models/HealthRecord');
const Medication = require('../models/Medication');
const Document = require('../models/Document');
const AccessGrant = require('../models/AccessGrant');
const { removeUpload } = require('../utils/files');
const { protect, requireFamily, isSameFamily } = require('../middleware/auth');

// @route   GET /api/members
// @desc    List all members in the family
router.get('/', protect, requireFamily, async (req, res) => {
  try {
    const family = await Family.findOne({ ownerId: req.user._id });
    if (!family) {
      return res.status(200).json({ success: true, count: 0, members: [] });
    }
    const members = await Member.find({ familyId: family._id }).sort({ createdAt: 1 });
    res.status(200).json({ success: true, count: members.length, members });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/members/:id
// @desc    Get single member with full health profile overview
router.get('/:id', protect, requireFamily, async (req, res) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check: Ensure member belongs to requester's family
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Access to this profile is restricted to family owner' });
    }

    // Get aggregated statistics
    const [allergies, chronicConditions, activeMeds, recentDocs, vitals, surgeries] = await Promise.all([
      HealthRecord.find({ memberId: member._id, type: 'allergy' }),
      HealthRecord.find({ memberId: member._id, type: 'chronic_condition' }),
      Medication.find({ memberId: member._id, isActive: true }),
      Document.find({ memberId: member._id }).sort({ recordDate: -1 }).limit(5),
      HealthRecord.find({ memberId: member._id, type: 'vital' }).sort({ createdAt: -1 }).limit(5),
      HealthRecord.find({ memberId: member._id, type: 'surgery' }).sort({ diagnosedDate: -1 }),
    ]);

    res.status(200).json({
      success: true,
      member,
      summary: {
        allergyCount: allergies.length,
        chronicConditionCount: chronicConditions.length,
        activeMedicationCount: activeMeds.length,
        documentCount: recentDocs.length,
      },
      allergies,
      chronicConditions,
      activeMeds,
      recentDocs,
      vitals,
      surgeries,
    });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/members
// @desc    Add new family member
router.post('/', protect, requireFamily, async (req, res) => {
  try {
    let family = await Family.findOne({ ownerId: req.user._id });
    if (!family) {
      family = await Family.create({
        familyName: `${req.user.name}'s Family`,
        ownerId: req.user._id,
      });
    }

    const {
      fullName,
      dateOfBirth,
      gender,
      relation,
      bloodGroup,
      emergencyContact,
      primaryDoctor,
      insuranceInfo,
      isEmergencyEnabled,
    } = req.body;

    const member = await Member.create({
      familyId: family._id,
      fullName,
      dateOfBirth,
      gender,
      relation,
      bloodGroup: bloodGroup || 'Unknown',
      emergencyContact,
      primaryDoctor,
      insuranceInfo,
      isEmergencyEnabled: isEmergencyEnabled !== false,
    });

    family.members.push(member._id);
    await family.save();

    res.status(201).json({ success: true, member });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/members/:id
// @desc    Update member profile
router.put('/:id', protect, requireFamily, async (req, res) => {
  try {
    let member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check: Ensure member belongs to requester's family
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot modify members of another family' });
    }

    const allowedFields = [
      'fullName',
      'dateOfBirth',
      'gender',
      'relation',
      'bloodGroup',
      'avatar',
      'emergencyContact',
      'primaryDoctor',
      'insuranceInfo',
      'isEmergencyEnabled',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field) && req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    member = await Member.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({ success: true, member });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/members/:id/emergency-code
// @desc    Replace the emergency code (old links and printed QR codes stop working)
router.post('/:id/emergency-code', protect, requireFamily, async (req, res) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot modify members of another family' });
    }
    member.emergencyCode = Member.newEmergencyCode();
    await member.save();
    res.status(200).json({ success: true, member });
  } catch (err) {
    res.status(err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/members/:id
// @desc    Delete member and associated medical data
router.delete('/:id', protect, requireFamily, async (req, res) => {
  try {
    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check: Ensure member belongs to requester's family
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot delete members of another family' });
    }

    // Everything about this person goes: records, medicines, documents and their
    // files, and every doctor share (so share links stop working at once).
    const docs = await Document.find({ memberId: member._id }).select('fileUrl');
    await Promise.all([
      Member.findByIdAndDelete(member._id),
      HealthRecord.deleteMany({ memberId: member._id }),
      Medication.deleteMany({ memberId: member._id }),
      Document.deleteMany({ memberId: member._id }),
      AccessGrant.deleteMany({ memberId: member._id }),
      Family.updateOne({ _id: member.familyId }, { $pull: { members: member._id } }),
    ]);
    await Promise.all(docs.map((d) => removeUpload(d.fileUrl)));

    res.status(200).json({ success: true, message: 'Member and all their health information deleted' });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

module.exports = router;
