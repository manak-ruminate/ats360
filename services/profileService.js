const AppError = require('../errors/AppError');
const { fieldFileUrl } = require('../config/uploads');
const { nz } = require('../utils/sanitize');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const {
  Candidate,
  CandidateEducation,
  CandidateExperience,
  CandidateIdDocument,
  Op,
} = require('../models');

const LOCKED_MSG = 'Candidate is marked as deployed. Profile and documents are locked.';

const PROFILE_CONFIGS = {
  education: {
    model: CandidateEducation,
    fields: ['level', 'course'],
    required: ['level'],
    searchFields: ['level', 'course', 'institution', 'board_university', 'grade'],
    files: { document: 'document_url' },
    order: [['id', 'DESC']],
  },
  experience: {
    model: CandidateExperience,
    fields: ['job_title', 'country', 'experience_years', 'experience_months'],
    required: ['job_title'],
    searchFields: ['job_title', 'company_name', 'country'],
    files: { document: 'document_url' },
    order: [['id', 'DESC']],
  },
  idDocuments: {
    model: CandidateIdDocument,
    fields: ['doc_type', 'doc_number', 'license_category', 'issue_date', 'expiry_date', 'issuing_authority'],
    required: ['doc_type'],
    searchFields: ['doc_type', 'doc_number', 'license_category', 'issuing_authority'],
    files: { document: 'document_url', document_back: 'document_back_url' },
    order: [['id', 'DESC']],
  },
};

const assertCandidateEditable = async (candidateId, userId) => {
  const candidate = await Candidate.findOne({ where: { id: candidateId, user_id: userId } });
  if (!candidate) throw new AppError('Candidate not found', 404);
  if (candidate.current_status === 'DEPLOYED') throw new AppError(LOCKED_MSG, 403);
};

const collectFileUrls = (fileMap, files, existing = {}) => {
  const out = {};
  Object.entries(fileMap).forEach(([field, col]) => {
    out[col] = fieldFileUrl(files, field, existing[col] || null);
  });
  return out;
};

const validateRequired = (required, body) => {
  const missing = required.filter(k => !nz(body[k]));
  if (missing.length) {
    throw new AppError(`Required: ${missing.join(', ')}`, 400);
  }
};

exports.listEntries = async (kind, candidateId, userId, query = {}) => {
  const cfg = PROFILE_CONFIGS[kind];
  const candidate = await Candidate.findOne({
    where: { id: candidateId, user_id: userId },
    attributes: ['id'],
  });
  if (!candidate) throw new AppError('Candidate not found', 404);

  const { page, limit, offset, search } = parsePagination(query);
  const where = { candidate_id: candidateId };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = cfg.searchFields.map(field => ({ [field]: { [Op.like]: like } }));
  }

  const { count: total, rows } = await cfg.model.findAndCountAll({
    where,
    order: cfg.order,
    limit,
    offset,
  });

  return {
    data: rows.map(r => r.get({ plain: true })),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createEntry = async (kind, candidateId, userId, body, files) => {
  const cfg = PROFILE_CONFIGS[kind];
  await assertCandidateEditable(candidateId, userId);
  validateRequired(cfg.required, body);

  const urls = collectFileUrls(cfg.files, files);
  const payload = { candidate_id: Number(candidateId), ...urls };
  cfg.fields.forEach(f => {
    payload[f] = nz(body[f]);
  });

  const created = await cfg.model.create(payload);
  return created.get({ plain: true });
};

exports.updateEntry = async (kind, entryId, userId, body, files) => {
  const cfg = PROFILE_CONFIGS[kind];
  const found = await cfg.model.findOne({
    where: { id: entryId },
    include: [
      {
        model: Candidate,
        as: 'candidate',
        where: { user_id: userId },
        attributes: ['id', 'current_status'],
        required: true,
      },
    ],
  });
  if (!found) throw new AppError('Entry not found', 404);
  if (found.candidate.current_status === 'DEPLOYED') throw new AppError(LOCKED_MSG, 403);

  validateRequired(cfg.required, body);

  const urls = collectFileUrls(cfg.files, files, found);
  const payload = { ...urls };
  cfg.fields.forEach(f => {
    payload[f] = nz(body[f]);
  });

  await found.update(payload);
  const reloaded = await cfg.model.findByPk(entryId);
  return reloaded.get({ plain: true });
};

exports.removeEntry = async (kind, entryId, userId) => {
  const cfg = PROFILE_CONFIGS[kind];
  const found = await cfg.model.findOne({
    where: { id: entryId },
    include: [
      {
        model: Candidate,
        as: 'candidate',
        where: { user_id: userId },
        attributes: ['id', 'current_status'],
        required: true,
      },
    ],
  });
  if (!found) throw new AppError('Entry not found', 404);
  if (found.candidate.current_status === 'DEPLOYED') throw new AppError(LOCKED_MSG, 403);

  await found.destroy();
};
