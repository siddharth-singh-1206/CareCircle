const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Document = require('../models/Document');
const Member = require('../models/Member');
const AccessGrant = require('../models/AccessGrant');
const upload = require('../middleware/upload');
const { protect, requireFamily, isSameFamily } = require('../middleware/auth');

// A doctor may open a document only through an active, unexpired grant that
// covers this member, the document's category and (if set) this exact document.
const doctorCanAccessDocument = async (user, doc) => {
  if (!user || user.role !== 'doctor') return false;
  const grants = await AccessGrant.find({
    ...AccessGrant.doctorMatch(user),
    memberId: doc.memberId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  });
  return grants.some((grant) => {
    const allowedCats = (grant.permittedCategories || []).flatMap(
      (c) => AccessGrant.DOC_CATEGORY_MAP[c] || []
    );
    if (!allowedCats.includes(doc.category)) return false;
    const docs = grant.permittedDocuments || [];
    return docs.length === 0 || docs.some((id) => id.toString() === doc._id.toString());
  });
};
const fs = require('fs');
const path = require('path');

// @route   GET /api/documents
// @desc    Get medical documents with filtering (isolated to requester's family)
router.get('/', protect, requireFamily, async (req, res) => {
  try {
    const { memberId, category } = req.query;
    const filter = {};

    // Tenancy isolation: restrict to user's family
    filter.familyId = req.userFamilyId;

    if (memberId) {
      if (!mongoose.Types.ObjectId.isValid(memberId)) {
        return res.status(400).json({ success: false, message: 'Invalid memberId format' });
      }
      filter.memberId = memberId;
    }
    if (category) filter.category = category;

    const documents = await Document.find(filter)
      .populate('memberId', 'fullName relation')
      .sort({ recordDate: -1, createdAt: -1 });

    res.status(200).json({ success: true, count: documents.length, documents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/documents
// @desc    Upload document file and create record
// Remove an uploaded file when the request fails after multer saved it.
const discardUpload = (req) => {
  if (req.file && req.file.path) fs.promises.unlink(req.file.path).catch(() => {});
};

const CATEGORIES = ['Prescription', 'Lab Report', 'Scan/X-Ray', 'Discharge Summary', 'Vaccine Certificate', 'Other'];

router.post('/', protect, requireFamily, upload.single('file'), async (req, res) => {
  try {
    const { memberId, title, category, doctorOrLab, recordDate, notes } = req.body;

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please attach a document or report file' });
    }

    if (category && !CATEGORIES.includes(category)) {
      discardUpload(req);
      return res.status(400).json({ success: false, message: 'Invalid document category' });
    }

    const member = mongoose.Types.ObjectId.isValid(memberId) ? await Member.findById(memberId) : null;
    if (!member) {
      discardUpload(req);
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Tenancy check: Ensure member belongs to requester's family
    if (!isSameFamily(req, member.familyId)) {
      discardUpload(req);
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot upload records to another family' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;

    const document = await Document.create({
      memberId,
      familyId: member.familyId,
      title: title || req.file.originalname,
      category: category || 'Prescription',
      fileUrl,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size,
      doctorOrLab,
      recordDate: recordDate || Date.now(),
      notes,
    });

    res.status(201).json({ success: true, document });
  } catch (err) {
    discardUpload(req);
    res.status(err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/documents/:id/file
// @desc    Secure, authenticated document download with tenant verification
router.get('/:id/file', protect, async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    // Tenancy check: Ensure document belongs to requester's family (or authorized doctor)
    const allowed = isSameFamily(req, doc.familyId) || (await doctorCanAccessDocument(req.user, doc));
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Forbidden: Access to this record is denied' });
    }

    if (doc.fileUrl && doc.fileUrl.startsWith('/uploads/')) {
      const filename = path.basename(doc.fileUrl);
      const filePath = path.join(__dirname, '../../uploads', filename);
      if (fs.existsSync(filePath)) {
        return res.sendFile(filePath);
      }
    }

    // If external or remote file URL
    res.redirect(doc.fileUrl);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/documents/:id
// @desc    Delete document record & local file
router.delete('/:id', protect, requireFamily, async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    // Tenancy check: Ensure document belongs to requester's family
    if (!isSameFamily(req, doc.familyId)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You cannot delete another family\'s document' });
    }

    // Try deleting physical file if stored locally
    if (doc.fileUrl && doc.fileUrl.startsWith('/uploads/')) {
      const filename = path.basename(doc.fileUrl);
      const filePath = path.join(__dirname, '../../uploads', filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    await Document.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Document deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
