const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { env } = require('./env');

const ROOT = path.join(__dirname, '../public/uploads');

const FOLDER_BY_FIELD = {
  candidate_photo: 'photos',
  photo: 'agents',
  consent_video: 'videos',
  front_image: 'passports',
  back_image: 'passports',
  passport_pdf: 'passports',
  document: 'documents',
  document_back: 'documents',
  cv_document: 'documents',
  gamca_doc: 'hiring',
  interview_form: 'hiring',
  offer_letter: 'hiring',
  pcc_doc: 'hiring',
  visa_doc: 'hiring',
  ticket_doc: 'hiring',
  aadhaar_image: 'documents',
  pan_image: 'documents',
  license_image: 'documents',
};

const dirFor = field => {
  const dir = path.join(ROOT, FOLDER_BY_FIELD[field] || 'misc');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

// multer file -> public URL, e.g. /uploads/passports/front_image_123.jpg
const fileUrl = f => (f ? `/uploads/${path.basename(f.destination)}/${f.filename}` : null);

// Extract uploaded file URL from a multer `req.files` map with optional fallback
const fieldFileUrl = (files, field, fallback = null) => (
  files?.[field]?.[0] ? fileUrl(files[field][0]) : fallback
);

// public URL -> disk path (blocks path traversal)
const urlToPath = u => {
  if (!u) return null;
  const rel = u.replace(/^\/(?:public\/)?uploads\//, '');
  const p = path.join(ROOT, path.normalize(rel));
  return p.startsWith(ROOT) ? p : null;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, dirFor(file.fieldname)),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.bin';
    const uid = crypto.randomBytes(4).toString('hex');
    cb(null, `${file.fieldname}_${Date.now()}_${uid}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.upload.maxFileSizeMb * 1024 * 1024,
  },
});

const agentUpload = upload.single('photo');

const candidateUpload = upload.fields([
  { name: 'candidate_photo', maxCount: 1 },
  { name: 'consent_video', maxCount: 1 },
  { name: 'cv_document', maxCount: 1 },
  { name: 'front_image', maxCount: 1 },
  { name: 'back_image', maxCount: 1 },
  { name: 'passport_pdf', maxCount: 1 },
  { name: 'aadhaar_image', maxCount: 1 },
  { name: 'pan_image', maxCount: 1 },
  { name: 'license_image', maxCount: 1 },
]);

const hiringUpload = upload.fields([
  { name: 'consent_video', maxCount: 1 },
  { name: 'gamca_doc', maxCount: 1 },
  { name: 'interview_form', maxCount: 1 },
  { name: 'offer_letter', maxCount: 1 },
  { name: 'pcc_doc', maxCount: 1 },
  { name: 'visa_doc', maxCount: 1 },
  { name: 'ticket_doc', maxCount: 1 },
]);

const entryUpload = upload.fields([
  { name: 'document', maxCount: 1 },
  { name: 'document_back', maxCount: 1 },
]);

module.exports = {
  ROOT,
  dirFor,
  fileUrl,
  fieldFileUrl,
  urlToPath,
  upload,
  agentUpload,
  candidateUpload,
  hiringUpload,
  entryUpload,
};
