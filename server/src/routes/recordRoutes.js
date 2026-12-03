const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const HealthRecord = require('../models/HealthRecord');
const Member = require('../models/Member');
const { protect, requireFamily, isSameFamily } = require('../middleware/auth');

// @route   GET /api/records
// @desc    Get health records, filterable by memberId and type
router.get('/', protect, requireFamily, async (req, res) => {
  try {
    const { memberId, type } = req.query;
    const filter = {};

    // Tenancy isolation
    filter.familyId = req.userFamilyId;

    if (memberId) {
      if (!mongoose.Types.ObjectId.isValid(memberId)) {
        return res.status(400).json({ success: false, message: 'Invalid memberId format' });
      }
      filter.memberId = memberId;
    }
    if (type) filter.type = type;

    const records = await HealthRecord.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: records.length, records });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/records
// @desc    Create new health record (allergy, condition, surgery, vital, vaccination)
router.post('/', protect, requireFamily, async (req, res) => {
  try {
    const { memberId, type, title, severity, diagnosedDate, notes, vitalData, vaccineData, isOngoing } = req.body;

    const member = await Member.findById(memberId);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot add records to another family' });
    }

    const record = await HealthRecord.create({
      memberId,
      familyId: member.familyId,
      type,
      title,
      severity,
      diagnosedDate: diagnosedDate || undefined,
      notes,
      vitalData,
      vaccineData,
      isOngoing: isOngoing !== undefined ? isOngoing : true,
    });

    res.status(201).json({ success: true, record });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/records/:id
// @desc    Update health record
router.put('/:id', protect, requireFamily, async (req, res) => {
  try {
    let record = await HealthRecord.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, record.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot modify records of another family' });
    }

    const allowedFields = [
      'type',
      'title',
      'severity',
      'diagnosedDate',
      'notes',
      'vitalData',
      'vaccineData',
      'isOngoing',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field) && req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    record = await HealthRecord.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({ success: true, record });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/records/:id
// @desc    Delete health record
router.delete('/:id', protect, requireFamily, async (req, res) => {
  try {
    const record = await HealthRecord.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, record.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot delete records of another family' });
    }

    await HealthRecord.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Record deleted' });
  } catch (err) {
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

module.exports = router;
