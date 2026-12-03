const express = require('express');
const router = express.Router();

const SLOTS = ['Morning', 'Afternoon', 'Evening', 'Night'];
const LOG_STATUSES = ['taken', 'missed', 'skipped'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The client sends its local calendar date; fall back to server date only if absent.
const resolveDate = (value) => {
  if (typeof value === 'string' && DATE_RE.test(value)) return value;
  return new Date().toISOString().split('T')[0];
};

// Does this medication have doses due on the given YYYY-MM-DD date?
const isDueOn = (med, dateStr) => {
  if (med.frequency === 'As needed (SOS)') return false;
  const day = new Date(`${dateStr}T00:00:00`);
  const start = med.startDate ? new Date(med.startDate) : null;
  const end = med.endDate ? new Date(med.endDate) : null;
  if (start && day < new Date(start.toISOString().split('T')[0] + 'T00:00:00')) return false;
  if (end && day > new Date(end.toISOString().split('T')[0] + 'T00:00:00')) return false;
  if (med.frequency === 'Weekly' && start) return day.getDay() === start.getDay();
  return true;
};

const sendError = (res, err) =>
  res
    .status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500)
    .json({ success: false, message: err.message });

const mongoose = require('mongoose');
const Medication = require('../models/Medication');
const Member = require('../models/Member');
const { protect, requireFamily, isSameFamily } = require('../middleware/auth');

// @route   GET /api/medications
// @desc    Get medications for a member or family
router.get('/', protect, requireFamily, async (req, res) => {
  try {
    const { memberId, activeOnly } = req.query;
    const filter = {};

    // Tenancy isolation
    filter.familyId = req.userFamilyId;

    if (memberId && mongoose.Types.ObjectId.isValid(memberId)) {
      filter.memberId = memberId;
    }
    if (activeOnly === 'true') filter.isActive = true;

    const medications = await Medication.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: medications.length, medications });
  } catch (err) {
    sendError(res, err);
  }
});

// @route   GET /api/medications/schedule/today
// @desc    Get consolidated schedule for today with taken status
router.get('/schedule/today', protect, requireFamily, async (req, res) => {
  try {
    const { memberId } = req.query;
    const filter = { isActive: true };

    // Tenancy isolation
    filter.familyId = req.userFamilyId;

    if (memberId && mongoose.Types.ObjectId.isValid(memberId)) {
      filter.memberId = memberId;
    }

    const medications = await Medication.find(filter).populate('memberId', 'fullName relation avatar');

    const today = resolveDate(req.query.date);

    const schedule = [];
    medications.forEach((med) => {
      if (!isDueOn(med, today)) return;
      (med.timingSlots || []).forEach((slotItem) => {
        const log = med.logs.find(
          (l) => l.date === today && l.timeSlot === slotItem.slot
        );

        schedule.push({
          medicationId: med._id,
          medicineName: med.medicineName,
          dosage: med.dosage,
          foodRelation: med.foodRelation,
          purpose: med.purpose,
          slot: slotItem.slot,
          time: slotItem.time || '',
          member: med.memberId,
          stockLeft: med.stockLeft,
          status: log ? log.status : 'pending',
          takenAt: log ? log.takenAt : null,
        });
      });
    });

    // Sort by typical routine: Morning -> Afternoon -> Evening -> Night
    const order = { Morning: 1, Afternoon: 2, Evening: 3, Night: 4 };
    schedule.sort((a, b) => (order[a.slot] || 5) - (order[b.slot] || 5));

    res.status(200).json({
      success: true,
      date: today,
      totalDoses: schedule.length,
      takenDoses: schedule.filter((s) => s.status === 'taken').length,
      schedule,
    });
  } catch (err) {
    sendError(res, err);
  }
});

// @route   POST /api/medications
// @desc    Add new medication
router.post('/', protect, requireFamily, async (req, res) => {
  try {
    const {
      memberId,
      medicineName,
      dosage,
      frequency,
      timingSlots,
      foodRelation,
      purpose,
      prescribedBy,
      startDate,
      endDate,
      stockLeft,
    } = req.body;

    const member = await Member.findById(memberId);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, member.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot add medications to another family' });
    }

    const slots = Array.isArray(timingSlots) ? timingSlots.filter((t) => t && SLOTS.includes(t.slot)) : [];
    if (frequency !== 'As needed (SOS)' && slots.length === 0) {
      return res.status(400).json({ success: false, message: 'Choose at least one time of day for this medicine' });
    }

    const medication = await Medication.create({
      memberId,
      familyId: member.familyId,
      medicineName,
      dosage,
      frequency,
      timingSlots: frequency === 'As needed (SOS)' ? [] : slots,
      foodRelation: foodRelation || 'Anytime',
      purpose,
      prescribedBy,
      startDate: startDate || Date.now(),
      endDate,
      stockLeft: stockLeft === undefined || stockLeft === null || stockLeft === '' ? null : stockLeft,
      isActive: true,
    });

    res.status(201).json({ success: true, medication });
  } catch (err) {
    sendError(res, err);
  }
});

// @route   POST /api/medications/:id/log
// @desc    Mark a dose as taken, missed, or skipped for a specific slot
router.post('/:id/log', protect, requireFamily, async (req, res) => {
  try {
    const { date, timeSlot, status } = req.body;
    if (!SLOTS.includes(timeSlot)) {
      return res.status(400).json({ success: false, message: 'Invalid time slot' });
    }
    const newStatus = status || 'taken';
    // 'pending' undoes a mark made by mistake: the dose goes back to waiting.
    if (newStatus !== 'pending' && !LOG_STATUSES.includes(newStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid dose status' });
    }
    const medDate = resolveDate(date);

    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ success: false, message: 'Medication not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, medication.familyId)) {
      return res.status(403).json({ success: false, message: "Forbidden: You cannot modify another family's medication" });
    }

    // One log per date + slot: re-logging changes the status instead of adding a dose.
    const existing = medication.logs.find((l) => l.date === medDate && l.timeSlot === timeSlot);
    const wasTaken = existing ? existing.status === 'taken' : false;
    const isTaken = newStatus === 'taken';

    if (newStatus === 'pending') {
      if (existing) medication.logs.pull(existing._id);
    } else if (existing) {
      existing.status = newStatus;
      existing.takenAt = new Date();
    } else {
      medication.logs.push({ date: medDate, timeSlot, status: newStatus, takenAt: new Date() });
    }

    // Stock follows the change in taken state (only when stock is tracked).
    if (typeof medication.stockLeft === 'number') {
      if (isTaken && !wasTaken) medication.stockLeft = Math.max(0, medication.stockLeft - 1);
      if (!isTaken && wasTaken) medication.stockLeft += 1;
    }

    await medication.save();
    res.status(200).json({ success: true, medication });
  } catch (err) {
    sendError(res, err);
  }
});

// @route   PUT /api/medications/:id
// @desc    Update medication
router.put('/:id', protect, requireFamily, async (req, res) => {
  try {
    let medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ success: false, message: 'Medication not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, medication.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot modify another family\'s medication' });
    }

    const allowedFields = [
      'medicineName',
      'dosage',
      'frequency',
      'timingSlots',
      'foodRelation',
      'purpose',
      'prescribedBy',
      'startDate',
      'endDate',
      'stockLeft',
      'isActive',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field) && req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    medication = await Medication.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({ success: true, medication });
  } catch (err) {
    sendError(res, err);
  }
});

// @route   DELETE /api/medications/:id
// @desc    Delete medication
router.delete('/:id', protect, requireFamily, async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ success: false, message: 'Medication not found' });
    }

    // Tenancy check
    if (!isSameFamily(req, medication.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot delete another family\'s medication' });
    }

    await Medication.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Medication deleted' });
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
