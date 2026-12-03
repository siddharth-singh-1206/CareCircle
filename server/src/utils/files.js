const fs = require('fs');
const path = require('path');

// Where uploaded files live. Set UPLOAD_DIR to a persistent disk in production;
// a relative value is taken from the server folder.
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(__dirname, '../..', process.env.UPLOAD_DIR)
  : path.join(__dirname, '../../uploads');

// Absolute path of a stored upload, or null if the URL is not a local upload.
// basename() keeps the path inside the uploads folder.
const uploadPath = (fileUrl) => {
  if (typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/')) return null;
  const name = path.basename(fileUrl);
  return name ? path.join(UPLOAD_DIR, name) : null;
};

// Path of an upload that exists on disk, or null.
const existingUploadPath = (fileUrl) => {
  const p = uploadPath(fileUrl);
  return p && fs.existsSync(p) ? p : null;
};

// Delete a stored upload. Seed sample files are shared by the demo data and kept.
const removeUpload = async (fileUrl) => {
  const p = uploadPath(fileUrl);
  if (!p || path.basename(p).startsWith('sample-')) return;
  try {
    await fs.promises.unlink(p);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Could not delete upload ${p}: ${err.message}`);
  }
};

module.exports = { UPLOAD_DIR, uploadPath, existingUploadPath, removeUpload };
