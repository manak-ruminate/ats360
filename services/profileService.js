const AppError = require('../errors/AppError');
const { fileUrl, fieldFileUrl } = require('../config/uploads');
const { nz } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const {
  Candidate,
  CandidateEducation,
  CandidateExperience,
  CandidateIdDocument,
  Op,
  sequelize,
} = require('../models');

const LOCKED_MSG = 'Candidate is marked as deployed. Profile and documents are locked.';

const PROFILE_CONFIGS = {
  education: {
    model: CandidateEducation,
    fields: ['level', 'course', 'institution', 'board_university', 'university', 'year_of_passing', 'grade'],
    required: ['level'],
    searchFields: ['level', 'course', 'institution', 'board_university', 'university', 'grade'],
    files: { document: 'document_url' },
    order: [['id', 'DESC']],
    prefixes: ['education_', 'edu_'],
  },
  experience: {
    model: CandidateExperience,
    fields: ['job_title', 'company_name', 'country', 'experience_years', 'experience_months'],
    required: ['job_title'],
    searchFields: ['job_title', 'company_name', 'country'],
    files: { document: 'document_url' },
    order: [['id', 'DESC']],
    prefixes: ['experience_', 'exp_'],
  },
  idDocuments: {
    model: CandidateIdDocument,
    fields: ['doc_type', 'doc_number', 'license_category', 'issue_date', 'expiry_date', 'issuing_authority'],
    required: ['doc_type'],
    searchFields: ['doc_type', 'doc_number', 'license_category', 'issuing_authority'],
    files: { document: 'document_url', document_back: 'document_back_url' },
    order: [['id', 'DESC']],
    prefixes: ['id_documents_', 'id_document_', 'id_'],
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

const validateRequired = (required, body, index = null) => {
  const missing = required.filter(k => !nz(body?.[k]));
  if (missing.length) {
    const suffix = index !== null ? ` at item ${index + 1}` : '';
    throw new AppError(`Required: ${missing.join(', ')}${suffix}`, 400);
  }
};

const parseJsonArray = (raw, fieldName = 'items') => {
  if (raw === undefined || raw === null || raw === '') return null;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      throw new AppError(`Invalid JSON array for ${fieldName}`, 400);
    }
  }
  throw new AppError(`${fieldName} must be an array`, 400);
};

const extractBulkItems = (kind, body) => {
  if (Array.isArray(body)) {
    return { items: body, isBulk: true };
  }
  const b = body || {};
  const listKeys = ['items', 'entries', 'data'];
  if (kind === 'education') listKeys.push('education');
  if (kind === 'experience') listKeys.push('experience');
  if (kind === 'idDocuments') listKeys.push('id_documents', 'idDocuments');

  for (const key of listKeys) {
    if (b[key] !== undefined) {
      return { items: parseJsonArray(b[key], key) || [], isBulk: true };
    }
  }
  return { items: [b], isBulk: false };
};

const pickIndexedFile = (cfg, files, field, index, allowPlainArray) => {
  if (!files) return null;
  const prefixes = [...(cfg.prefixes || []), ''];
  for (const prefix of prefixes) {
    const candidates = [
      files[`${prefix}${index}_${field}`]?.[0],
      files[`${prefix}${field}_${index}`]?.[0],
      files[`${prefix}${field}[${index}]`]?.[0],
      files[`${prefix}${field}s`]?.[index],
    ];
    const hit = candidates.find(Boolean);
    if (hit) return fileUrl(hit);
  }
  if (allowPlainArray && files[field]?.[index]) {
    return fileUrl(files[field][index]);
  }
  return null;
};

const collectIndexedFileUrls = (cfg, files, index, item, allowPlainArray) => {
  const out = {};
  Object.entries(cfg.files).forEach(([field, col]) => {
    out[col] = pickIndexedFile(cfg, files, field, index, allowPlainArray) || nz(item?.[col]);
  });
  return out;
};

const buildEntryPayload = (cfg, candidateId, item, urls, index = null) => {
  validateRequired(cfg.required, item, index);
  const payload = { candidate_id: Number(candidateId), ...urls };
  cfg.fields.forEach(f => {
    payload[f] = nz(item[f]);
  });
  return payload;
};

const prepareBulkPayloads = (kind, candidateId, items, files, { allowPlainArray = false } = {}) => {
  const cfg = PROFILE_CONFIGS[kind];
  if (!Array.isArray(items) || !items.length) {
    throw new AppError(`At least one ${kind} entry is required`, 400);
  }
  return items.map((item, idx) => {
    const urls = collectIndexedFileUrls(cfg, files, idx, item, allowPlainArray);
    return buildEntryPayload(cfg, candidateId, item, urls, idx);
  });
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
    const allRows = await cfg.model.findAll({
      where,
      order: cfg.order,
    });
    const plainAll = allRows.map(r => r.get({ plain: true }));
    const matched = filterBySearch(plainAll, search, cfg.searchFields);
    const pageData = matched.slice(offset, offset + limit);
    return {
      data: pageData,
      pagination: buildPaginationMeta(page, limit, matched.length, pageData.length),
    };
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
  const { items, isBulk } = extractBulkItems(kind, body);

  if (!isBulk) {
    const urls = collectFileUrls(cfg.files, files);
    const payload = buildEntryPayload(cfg, candidateId, items[0], urls);
    const created = await cfg.model.create(payload);
    return created.get({ plain: true });
  }

  const payloads = prepareBulkPayloads(kind, candidateId, items, files, { allowPlainArray: true });
  const created = await sequelize.transaction(transaction => (
    cfg.model.bulkCreate(payloads, { transaction })
  ));
  return created.map(r => r.get({ plain: true }));
};

exports.createBulkEntries = async (kind, candidateId, userId, body, files) => {
  const cfg = PROFILE_CONFIGS[kind];
  await assertCandidateEditable(candidateId, userId);
  const { items } = extractBulkItems(kind, body);
  const payloads = prepareBulkPayloads(kind, candidateId, items, files, { allowPlainArray: true });
  const created = await sequelize.transaction(transaction => (
    cfg.model.bulkCreate(payloads, { transaction })
  ));
  return created.map(r => r.get({ plain: true }));
};

exports.parseBulkSections = (body = {}) => ({
  education: parseJsonArray(body.education, 'education'),
  experience: parseJsonArray(body.experience, 'experience'),
  idDocuments: parseJsonArray(body.id_documents ?? body.idDocuments, 'id_documents'),
});

exports.prepareAllBulkPayloads = (candidateId, sections, files) => ({
  education: sections.education?.length
    ? prepareBulkPayloads('education', candidateId, sections.education, files)
    : [],
  experience: sections.experience?.length
    ? prepareBulkPayloads('experience', candidateId, sections.experience, files)
    : [],
  idDocuments: sections.idDocuments?.length
    ? prepareBulkPayloads('idDocuments', candidateId, sections.idDocuments, files)
    : [],
});

exports.insertBulkSections = async (transaction, candidateId, sections, files) => {
  const prepared = exports.prepareAllBulkPayloads(candidateId, sections, files);
  const [edu, exp, docs] = await Promise.all([
    prepared.education.length
      ? CandidateEducation.bulkCreate(prepared.education, { transaction })
      : [],
    prepared.experience.length
      ? CandidateExperience.bulkCreate(prepared.experience, { transaction })
      : [],
    prepared.idDocuments.length
      ? CandidateIdDocument.bulkCreate(prepared.idDocuments, { transaction })
      : [],
  ]);

  return {
    education: edu.map(r => r.get({ plain: true })),
    experience: exp.map(r => r.get({ plain: true })),
    id_documents: docs.map(r => r.get({ plain: true })),
  };
};

exports.createBulkProfile = async (candidateId, userId, body, files) => {
  await assertCandidateEditable(candidateId, userId);
  const sections = exports.parseBulkSections(body);
  const totalCount = (sections.education?.length || 0)
    + (sections.experience?.length || 0)
    + (sections.idDocuments?.length || 0);
  if (!totalCount) {
    throw new AppError('Provide at least one education, experience, or id_documents entry', 400);
  }

  return sequelize.transaction(transaction => (
    exports.insertBulkSections(transaction, candidateId, sections, files)
  ));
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
