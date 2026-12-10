const path = require('path');
const fs = require('fs');
const AppError = require('../errors/AppError');
const { dirFor, fieldFileUrl, urlToPath } = require('../config/uploads');
const { buildScannedPassportPdf } = require('../utils/scanPdf');
const { nz } = require('../utils/sanitize');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const {
  Candidate,
  CandidateDocument,
  CandidateEducation,
  CandidateExperience,
  CandidateIdDocument,
  CandidateInterviewAttempt,
  CandidateHiring,
  Agent,
  Op,
  Sequelize,
  sequelize,
} = require('../models');
const interviewService = require('./interviewService');
const profileService = require('./profileService');

const PASSPORT_FIELDS = [
  'passport_number', 'passport_category', 'surname', 'given_names', 'nationality',
  'date_of_birth', 'sex', 'place_of_birth', 'date_of_issue', 'passport_expiry',
  'place_of_issue', 'file_number', 'father_name', 'mother_name', 'address',
];

const sanitizeVideoUrl = raw => {
  const val = nz(raw);
  if (!val || !val.startsWith('/uploads/videos/')) return null;
  const resolved = urlToPath(val);
  return resolved && fs.existsSync(resolved) ? val : null;
};

const makePassportPdf = async (candidateId, frontPath, backPath) => {
  try {
    if (!frontPath && !backPath) return null;
    const fileName = `passport_${candidateId}_${Date.now()}.pdf`;
    await buildScannedPassportPdf({
      frontPath,
      backPath,
      outPath: path.join(dirFor('passport_pdf'), fileName),
    });
    return `/uploads/passports/${fileName}`;
  } catch (e) {
    console.error('Passport PDF generation failed:', e.message);
    return null;
  }
};

const loadProfile = async id => {
  const candidate = await Candidate.findByPk(id, {
    include: [
      { model: Agent, as: 'agent', attributes: [] },
      { model: CandidateDocument, as: 'documents' },
    ],
    attributes: {
      include: [[Sequelize.col('agent.name'), 'agent_name']],
    },
  });
  return candidate ? candidate.get({ plain: true }) : null;
};

exports.listCandidates = async (userId, query) => {
  const { page, limit, offset, search } = parsePagination(query);
  const status = (query.status || 'ALL').trim();

  const where = { user_id: userId };
  if (status && status !== 'ALL') {
    where.current_status = status;
  }
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { full_name: { [Op.like]: like } },
      { phone: { [Op.like]: like } },
      { candidate_code: { [Op.like]: like } },
      { profession_applied: { [Op.like]: like } },
      { '$documents.passport_number$': { [Op.like]: like } },
    ];
  }

  const { count: total, rows } = await Candidate.findAndCountAll({
    where,
    include: [
      { model: Agent, as: 'agent', attributes: [], required: false },
      { model: CandidateDocument, as: 'documents', attributes: [], required: false },
    ],
    attributes: {
      include: [
        [Sequelize.col('agent.name'), 'agent_name'],
        [Sequelize.col('agent.channel_type'), 'agent_channel'],
      ],
    },
    subQuery: false,
    distinct: true,
    order: [['id', 'DESC']],
    limit,
    offset,
  });

  return {
    data: rows.map(r => r.get({ plain: true })),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

const normalizeDateFilter = raw => {
  const trimmed = nz(raw);
  if (!trimmed || ['all', 'null', 'undefined'].includes(trimmed.toLowerCase())) {
    return null;
  }
  const part = trimmed.split('T')[0];
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(part);
  if (!m) {
    throw new AppError('Invalid date format. Use YYYY-MM-DD', 400);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    throw new AppError('Invalid date', 400);
  }
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

exports.listCandidatesView = async (userId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const day = normalizeDateFilter(query.date);
  const where = { user_id: userId };

  if (day) {
    where[Op.and] = [
      Sequelize.where(Sequelize.fn('DATE', Sequelize.col('Candidate.created_at')), day),
    ];
  }

  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { full_name: { [Op.like]: like } },
      { candidate_code: { [Op.like]: like } },
      { '$documents.passport_number$': { [Op.like]: like } },
    ];
  }

  const { count: total, rows } = await Candidate.findAndCountAll({
    where,
    include: [
      { model: CandidateDocument, as: 'documents', attributes: [], required: false },
    ],
    attributes: [
      'id',
      'candidate_code',
      'full_name',
      'candidate_photo_url',
      'created_at',
      [Sequelize.col('documents.passport_number'), 'passport_number'],
    ],
    subQuery: false,
    distinct: true,
    order: [['id', 'DESC']],
    limit,
    offset,
    raw: true,
  });

  return {
    data: rows,
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.getCandidateById = async (id, userId) => {
  const owned = await Candidate.findOne({ where: { id, user_id: userId }, attributes: ['id'] });
  if (!owned) {
    throw new AppError('Candidate not found', 404);
  }
  return loadProfile(id);
};

exports.deleteCandidate = async (id, userId) => {
  await sequelize.transaction(async transaction => {
    const candidate = await Candidate.findOne({ where: { id, user_id: userId }, transaction });
    if (!candidate) {
      throw new AppError('Candidate not found', 404);
    }

    const where = { candidate_id: candidate.id };
    await Promise.all([
      CandidateDocument.destroy({ where, transaction }),
      CandidateEducation.destroy({ where, transaction }),
      CandidateExperience.destroy({ where, transaction }),
      CandidateIdDocument.destroy({ where, transaction }),
      CandidateInterviewAttempt.destroy({ where, transaction }),
      CandidateHiring.destroy({ where, transaction }),
    ]);

    await candidate.destroy({ transaction });
  });

  return Number(id);
};

exports.createCandidate = async (userId, body, files = {}) => {
  const fullName = nz(body.full_name) || nz(`${body.given_names || ''} ${body.surname || ''}`);
  if (!fullName || !nz(body.phone)) {
    throw new AppError('Name and phone number are required', 400);
  }

  const passportNo = nz(body.passport_number)?.toUpperCase() || null;
  if (passportNo) {
    const dup = await CandidateDocument.findOne({
      where: { passport_number: passportNo },
      include: [
        {
          model: Candidate,
          as: 'candidate',
          where: { user_id: userId },
          attributes: ['id', 'full_name'],
          required: true,
        },
      ],
    });
    if (dup) {
      throw new AppError(
        `Passport ${passportNo} is already registered for ${dup.candidate.full_name}`,
        409,
      );
    }
  }

  const bulkSections = profileService.parseBulkSections(body);
  profileService.prepareAllBulkPayloads(0, bulkSections, files);

  let bulkCreated = null;
  const candidateId = await sequelize.transaction(async transaction => {
    const created = await Candidate.create(
      {
        user_id: userId,
        full_name: fullName,
        phone: body.phone.trim(),
        email: nz(body.email),
        gender: nz(body.gender) || 'Male',
        date_of_birth: nz(body.date_of_birth),
        target_country: nz(body.target_country),
        profession_applied: nz(body.profession_applied),
        source_type: nz(body.source_type) || 'DIRECT',
        agent_id: body.agent_id ? Number(body.agent_id) : null,
        candidate_photo_url: fieldFileUrl(files, 'candidate_photo'),
        consent_video_url: fieldFileUrl(files, 'consent_video', sanitizeVideoUrl(body.consent_video_url)),
        cv_url: fieldFileUrl(files, 'cv_document'),
      },
      { transaction },
    );

    const code = `C360-${String(created.id).padStart(4, '0')}`;
    await created.update({ candidate_code: code }, { transaction });

    await CandidateDocument.create(
      {
        candidate_id: created.id,
        passport_number: passportNo,
        passport_category: body.passport_category === 'ECR' ? 'ECR' : 'ECNR',
        surname: nz(body.surname),
        given_names: nz(body.given_names),
        nationality: nz(body.nationality) || 'IND',
        date_of_birth: nz(body.date_of_birth),
        sex: nz(body.sex),
        place_of_birth: nz(body.place_of_birth),
        date_of_issue: nz(body.date_of_issue),
        passport_expiry: nz(body.passport_expiry),
        place_of_issue: nz(body.place_of_issue),
        file_number: nz(body.file_number),
        father_name: nz(body.father_name),
        mother_name: nz(body.mother_name),
        address: nz(body.address),
        front_image_url: fieldFileUrl(files, 'front_image'),
        back_image_url: fieldFileUrl(files, 'back_image'),
      },
      { transaction },
    );

    if (bulkSections.education?.length || bulkSections.experience?.length || bulkSections.idDocuments?.length) {
      bulkCreated = await profileService.insertBulkSections(transaction, created.id, bulkSections, files);
    }

    return created.id;
  });

  // try {
  //   // await interviewService.assignCandidateToTodaysInterview(userId, candidateId, nz(body.target_country));
  // } catch (err) {
  //   console.error('Auto-assign to today interview failed:', err.message);
  // }

  const pdfUrl = await makePassportPdf(
    candidateId,
    files.front_image?.[0]?.path,
    files.back_image?.[0]?.path,
  );
  if (pdfUrl) {
    await CandidateDocument.update(
      { passport_pdf_url: pdfUrl },
      { where: { candidate_id: candidateId } },
    );
  }

  const profile = await loadProfile(candidateId);
  return bulkCreated ? { ...profile, ...bulkCreated } : profile;
};

exports.updateCandidateDocuments = async (id, userId, body, files = {}) => {
  const cur = await Candidate.findOne({ where: { id, user_id: userId } });
  if (!cur) {
    throw new AppError('Candidate not found', 404);
  }
  if (cur.current_status === 'DEPLOYED') {
    throw new AppError('Candidate is marked as deployed. Profile and documents are locked.', 403);
  }

  await cur.update({
    full_name: nz(body.full_name) || cur.full_name,
    phone: nz(body.phone) || cur.phone,
    email: body.email !== undefined ? nz(body.email) : cur.email,
    gender: nz(body.gender) || cur.gender,
    date_of_birth: body.date_of_birth !== undefined ? nz(body.date_of_birth) : cur.date_of_birth,
    target_country: body.target_country !== undefined ? nz(body.target_country) : cur.target_country,
    profession_applied: body.profession_applied !== undefined ? nz(body.profession_applied) : cur.profession_applied,
    candidate_photo_url: fieldFileUrl(files, 'candidate_photo', cur.candidate_photo_url),
    consent_video_url: fieldFileUrl(
      files,
      'consent_video',
      sanitizeVideoUrl(body.consent_video_url) || cur.consent_video_url,
    ),
    cv_url: fieldFileUrl(files, 'cv_document', cur.cv_url),
  });

  const [doc] = await CandidateDocument.findOrCreate({
    where: { candidate_id: id },
    defaults: { candidate_id: Number(id) },
  });

  const updates = {};
  PASSPORT_FIELDS.forEach(field => {
    if (body[field] !== undefined) {
      let val = nz(body[field]);
      if (field === 'passport_number' && val) val = val.toUpperCase();
      if (field === 'passport_category') val = val === 'ECR' ? 'ECR' : 'ECNR';
      updates[field] = val;
    }
  });
  if (files.front_image?.[0]) updates.front_image_url = fieldFileUrl(files, 'front_image');
  if (files.back_image?.[0]) updates.back_image_url = fieldFileUrl(files, 'back_image');

  if (Object.keys(updates).length) {
    await doc.update(updates);
  }

  if (files.front_image?.[0] || files.back_image?.[0]) {
    await doc.reload();
    const oldPdf = urlToPath(doc.passport_pdf_url);
    const pdfUrl = await makePassportPdf(
      id,
      urlToPath(doc.front_image_url),
      urlToPath(doc.back_image_url),
    );
    if (pdfUrl) {
      await doc.update({ passport_pdf_url: pdfUrl });
      if (oldPdf) fs.unlink(oldPdf, () => { });
    }
  }

  return loadProfile(id);
};

exports.deleteCandidate = async (id, userId) => {
  await sequelize.transaction(async transaction => {
    const candidate = await Candidate.findOne({ where: { id, user_id: userId }, transaction });
    if (!candidate) {
      throw new AppError('Candidate not found', 404);
    }

    const where = { candidate_id: candidate.id };
    await Promise.all([
      CandidateDocument.destroy({ where, transaction }),
      CandidateEducation.destroy({ where, transaction }),
      CandidateExperience.destroy({ where, transaction }),
      CandidateIdDocument.destroy({ where, transaction }),
      CandidateInterviewAttempt.destroy({ where, transaction }),
      CandidateHiring.destroy({ where, transaction }),
    ]);

    await candidate.destroy({ transaction });
  });

  return Number(id);
};
