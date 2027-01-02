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
  stamped_visa: 'hiring',
  immigration_clearance: 'hiring',
  siged_affidavit: 'hiring',
  signed_affidavit: 'hiring',
  signed_undertaking: 'hiring',
  signed_undertaking_eng_hindi: 'hiring',
  aadhaar_image: 'documents',
  pan_image: 'documents',
  license_image: 'documents',
};

const dirFor = field => {
  const mapped = FOLDER_BY_FIELD[field]
    || (/^(document|education|experience|id_doc)/.test(field) ? 'documents' : 'misc');
  const dir = path.join(ROOT, mapped);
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
  const rel = String(u)
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/(?:public\/)?uploads\//, '')
    .replace(/^uploads\//, '');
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

const anyUploadAsMap = (req, res, next) => {
  upload.any()(req, res, err => {
    if (err) return next(err);
    const map = {};
    if (Array.isArray(req.files)) {
      req.files.forEach(file => {
        (map[file.fieldname] = map[file.fieldname] || []).push(file);
      });
    }
    req.files = map;
    return next();
  });
};

const tmpChunkDir = path.join(ROOT, 'videos/.tmp');
fs.mkdirSync(tmpChunkDir, { recursive: true });
const chunkMulter = multer({
  dest: tmpChunkDir,
  limits: {
    fileSize: env.upload.maxFileSizeMb * 1024 * 1024,
  },
});

const chunkUpload = (req, res, next) => {
  if (req.is('application/octet-stream')) {
    const chunks = [];
    let total = 0;
    let aborted = false;
    const maxBytes = env.upload.maxFileSizeMb * 1024 * 1024;
    req.on('data', buf => {
      if (aborted) return;
      total += buf.length;
      if (total > maxBytes) {
        aborted = true;
        return next(Object.assign(new Error('File too large'), { statusCode: 400 }));
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (aborted) return;
      req.rawChunkBuffer = Buffer.concat(chunks);
      req.files = {};
      next();
    });
    req.on('error', err => {
      if (aborted) return;
      aborted = true;
      next(err);
    });
    req.on('aborted', () => {
      if (aborted) return;
      aborted = true;
      next(new Error('Request aborted'));
    });
    req.on('close', () => {
      if (aborted || req.readableEnded) return;
      aborted = true;
      next(new Error('Request closed'));
    });
    return;
  }

  chunkMulter.any()(req, res, err => {
    if (err) return next(err);
    const map = {};
    if (Array.isArray(req.files)) {
      req.files.forEach(file => {
        (map[file.fieldname] = map[file.fieldname] || []).push(file);
      });
    }
    req.files = map;
    return next();
  });
};

const agentUpload = upload.single('photo');

const candidateUpload = anyUploadAsMap;

const hiringUpload = upload.fields([
  { name: 'consent_video', maxCount: 1 },
  { name: 'gamca_doc', maxCount: 1 },
  { name: 'interview_form', maxCount: 1 },
  { name: 'offer_letter', maxCount: 1 },
  { name: 'pcc_doc', maxCount: 1 },
  { name: 'visa_doc', maxCount: 1 },
  { name: 'ticket_doc', maxCount: 1 },
  { name: 'stamped_visa', maxCount: 1 },
  { name: 'immigration_clearance', maxCount: 1 },
  { name: 'siged_affidavit', maxCount: 1 },
  { name: 'signed_affidavit', maxCount: 1 },
  { name: 'signed_undertaking', maxCount: 1 },
  { name: 'signed_undertaking_eng_hindi', maxCount: 1 },
]);

const entryUpload = anyUploadAsMap;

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
  chunkUpload,
};
