const path = require('path');
const fs = require('fs');
const AppError = require('../errors/AppError');
const { dirFor, fieldFileUrl, urlToPath } = require('../config/uploads');
const { buildScannedPassportPdf } = require('../utils/scanPdf');
const { nz } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const {
  Candidate,
  CandidateDocument,
  CandidateEducation,
  CandidateExperience,
  CandidateIdDocument,
  CandidateInterviewAttempt,
  CandidateHiring,
  Agent,
  User,
  SystemSetting,
  Op,
  Sequelize,
  sequelize,
} = require('../models');
const { resolveUserContext } = require('./accountUserService');
const interviewService = require('./interviewService');
const profileService = require('./profileService');
const notificationService = require('./notificationService');
const { emitCandidateProfile } = require('../config/socket');

const resolveCandidateNotifyIds = async (candidate, actorUserId) => {
  const ids = [actorUserId, candidate?.user_id].filter(Boolean);
  if (candidate?.agent_id) {
    const agent = await Agent.findByPk(candidate.agent_id, { attributes: ['user_id'], raw: true });
    if (agent?.user_id) ids.push(agent.user_id);
  }
  const cleanEmail = nz(candidate?.email)?.toLowerCase();
  if (cleanEmail) {
    const candUser = await User.findOne({
      where: { email: { [Op.in]: exactMatchCandidates(cleanEmail, { caseInsensitive: true }) } },
      attributes: ['id'],
      raw: true,
    });
    if (candUser?.id) ids.push(candUser.id);
  }
  return [...new Set(ids.map(Number).filter(n => Number.isInteger(n) && n > 0))];
};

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

const normalizeLanguage = raw => (
  Array.isArray(raw)
    ? nz(raw.map(v => nz(v)).filter(Boolean).join(', '))
    : nz(raw)
);

const parseEmergencyContacts = raw => {
  if (raw === undefined) return undefined;
  if (raw === null) return null;

  let parsed = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new AppError('Invalid JSON format for emergency_contacts', 400);
    }
  }

  if (Array.isArray(parsed)) {
    return parsed.filter(item => item !== null && item !== undefined);
  }
  if (parsed && typeof parsed === 'object') {
    return parsed;
  }
  throw new AppError('emergency_contacts must be a JSON array or object', 400);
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

const loadCleanProfile = async id => {
  const [candidate, systemOff] = await Promise.all([
    Candidate.findByPk(id, {
      attributes: [
        'id',
        'candidate_code',
        'full_name',
        'phone',
        'email',
        'gender',
        'marital_status',
        'spouse_name',
        'religion',
        'language',
        'date_of_birth',
        'target_country',
        'profession_applied',
        'current_status',
        'source_type',
        [Sequelize.col('agent.name'), 'agent_name'],
        'candidate_photo_url',
        'consent_video_url',
        'cv_url',
        'emergency_contacts',
      ],
      include: [
        { model: Agent, as: 'agent', attributes: [], required: false },
        {
          model: CandidateDocument,
          as: 'documents',
          required: false,
          attributes: [
            'passport_number',
            'passport_category',
            'surname',
            'given_names',
            'nationality',
            'sex',
            'date_of_birth',
            'place_of_birth',
            'date_of_issue',
            'passport_expiry',
            'place_of_issue',
            'file_number',
            'father_name',
            'mother_name',
            'address',
            'front_image_url',
            'back_image_url',
            'passport_pdf_url',
          ],
        },
      ],
    }),
    SystemSetting.getSystemOff(),
  ]);
  if (!candidate) return null;
  const plain = candidate.get({ plain: true });
  return {
    ...plain,
    system_off: systemOff,
    documents: plain.documents || null,
  };
};

exports.listCandidates = async (userId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const status = nz(query.status);
  const professionApplied = nz(query.profession_applied);
  const targetCountry = nz(query.target_country);
  const sourceType = nz(query.source_type);
  const agentIdRaw = nz(query.agent_id);

  const baseWhere = { user_id: userId };
  if (professionApplied && professionApplied.toUpperCase() !== 'ALL') {
    baseWhere.profession_applied = professionApplied;
  }
  if (targetCountry && targetCountry.toUpperCase() !== 'ALL') {
    baseWhere.target_country = targetCountry;
  }
  if (sourceType && sourceType.toUpperCase() !== 'ALL') {
    baseWhere.source_type = sourceType.toUpperCase();
  }
  if (agentIdRaw && agentIdRaw.toUpperCase() !== 'ALL') {
    const agentId = Number(agentIdRaw);
    if (!Number.isInteger(agentId) || agentId <= 0) {
      throw new AppError('Valid agent_id is required', 400);
    }
    baseWhere.agent_id = agentId;
  }
  const where = { ...baseWhere };
  const hasStatusFilter = status && status.toUpperCase() !== 'ALL';
  if (hasStatusFilter) {
    where.current_status = status.toUpperCase();
  }

  if (search) {
    const allRows = await Candidate.findAll({
      where: baseWhere,
      include: [
        { model: Agent, as: 'agent', attributes: [], required: false },
        { model: CandidateDocument, as: 'documents', attributes: [], required: false },
      ],
      attributes: {
        include: [
          [Sequelize.col('agent.name'), 'agent_name'],
          [Sequelize.col('agent.channel_type'), 'agent_channel'],
          [Sequelize.col('documents.passport_number'), 'passport_number'],
        ],
      },
      subQuery: false,
      order: [['id', 'DESC']],
    });

    const plainAll = allRows.map(r => r.get({ plain: true }));
    const searchMatched = filterBySearch(plainAll, search, [
      'full_name', 'phone', 'candidate_code', 'email', 'profession_applied',
      'target_country', 'agent_name', 'passport_number',
      'marital_status', 'spouse_name', 'religion', 'language',
    ]);

    const kpis = { total: 0, interviewing: 0, selected: 0, deployed: 0 };
    searchMatched.forEach(r => {
      kpis.total += 1;
      const key = String(r.current_status || '').toLowerCase();
      if (key === 'interviewing' || key === 'selected' || key === 'deployed') {
        kpis[key] += 1;
      }
    });

    const statusMatched = hasStatusFilter
      ? searchMatched.filter(r => String(r.current_status || '').toUpperCase() === status.toUpperCase())
      : searchMatched;
    const data = statusMatched.slice(offset, offset + limit);

    return {
      data,
      kpis,
      pagination: buildPaginationMeta(page, limit, statusMatched.length, data.length),
    };
  }

  const [{ count: total, rows }, kpiRows] = await Promise.all([
    Candidate.findAndCountAll({
      where,
      include: [
        { model: Agent, as: 'agent', attributes: [], required: false },
        { model: CandidateDocument, as: 'documents', attributes: [], required: false },
      ],
      attributes: {
        include: [
          [Sequelize.col('agent.name'), 'agent_name'],
          [Sequelize.col('agent.channel_type'), 'agent_channel'],
          [Sequelize.col('documents.passport_number'), 'passport_number'],
        ],
      },
      subQuery: false,
      distinct: true,
      order: [['id', 'DESC']],
      limit,
      offset,
    }),
    Candidate.findAll({
      where: baseWhere,
      include: search ? [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }] : [],
      attributes: [
        'current_status',
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('Candidate.id'))), 'count'],
      ],
      group: ['Candidate.current_status'],
      subQuery: false,
      raw: true,
    }),
  ]);

  const kpis = { total: 0, interviewing: 0, selected: 0, deployed: 0 };
  kpiRows.forEach(r => {
    const count = Number(r.count) || 0;
    kpis.total += count;
    const key = String(r.current_status || '').toLowerCase();
    if (key === 'interviewing' || key === 'selected' || key === 'deployed') {
      kpis[key] = count;
    }
  });

  return {
    data: rows.map(r => r.get({ plain: true })),
    kpis,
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
    const allRows = await Candidate.findAll({
      where,
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
      attributes: [
        'id',
        'candidate_code',
        'full_name',
        'candidate_photo_url',
        'created_at',
        [Sequelize.col('documents.passport_number'), 'passport_number'],
      ],
      subQuery: false,
      order: [['id', 'DESC']],
      raw: true,
    });
    const matched = filterBySearch(allRows, search, ['full_name', 'candidate_code', 'passport_number']);
    const data = matched.slice(offset, offset + limit);
    return {
      data,
      pagination: buildPaginationMeta(page, limit, matched.length, data.length),
    };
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

exports.getCandidateById = async (id, userOrId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);

  if (id !== undefined && id !== null && String(id).trim() !== '') {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new AppError('Valid candidate id is required', 400);
    }

    let where = { id: numericId };
    if (!isAdmin) {
      const ownAgent = await Agent.findOne({
        where: { user_id: userId },
        attributes: ['id'],
        raw: true,
      });
      where = ownAgent
        ? { id: numericId, [Op.or]: [{ user_id: userId }, { agent_id: ownAgent.id }] }
        : { id: numericId, user_id: userId };
    }

    const owned = await Candidate.findOne({ where, attributes: ['id'], raw: true });
    if (!owned) {
      throw new AppError('Candidate not found', 404);
    }
    return loadCleanProfile(owned.id);
  }

  const loginUser =
    userOrId && typeof userOrId === 'object' && userOrId.email
      ? userOrId
      : await User.findByPk(userId, { attributes: ['id', 'email'], raw: true });

  const cleanEmail = nz(loginUser?.email)?.toLowerCase() || null;

  let owned = null;
  if (cleanEmail) {
    owned = await Candidate.findOne({
      where: { email: { [Op.in]: exactMatchCandidates(cleanEmail, { caseInsensitive: true }) } },
      attributes: ['id'],
      order: [['id', 'DESC']],
      raw: true,
    });
  }
  if (!owned) {
    owned = await Candidate.findOne({
      where: { user_id: userId },
      attributes: ['id'],
      order: [['id', 'DESC']],
      raw: true,
    });
  }
  if (!owned && !isAdmin) {
    const ownAgent = await Agent.findOne({
      where: { user_id: userId },
      attributes: ['id'],
      raw: true,
    });
    if (ownAgent) {
      owned = await Candidate.findOne({
        where: { agent_id: ownAgent.id },
        attributes: ['id'],
        order: [['id', 'DESC']],
        raw: true,
      });
    }
  }

  if (!owned) {
    throw new AppError('Candidate not found', 404);
  }
  return loadCleanProfile(owned.id);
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

exports.createCandidate = async (userOrId, body, files = {}) => {
  const { userId, isAdmin, role, roleId } = await resolveUserContext(userOrId);
  const fullName = nz(body.full_name) || nz(`${body.given_names || ''} ${body.surname || ''}`);
  if (!fullName || !nz(body.phone)) {
    throw new AppError('Name and phone number are required', 400);
  }

  const isAgentUser = !isAdmin && (String(role || '').toLowerCase() === 'agent' || Number(roleId) === 3);
  const ownAgent = isAgentUser
    ? await Agent.findOne({ where: { user_id: userId }, attributes: ['id'], raw: true })
    : null;
  const resolvedSourceType = isAgentUser ? 'AGENT' : (nz(body.source_type)?.toUpperCase() || 'DIRECT');
  const resolvedAgentId = ownAgent ? ownAgent.id : (body.agent_id ? Number(body.agent_id) : null);

  const passportNo = nz(body.passport_number)?.toUpperCase() || null;
  if (passportNo) {
    const dup = await CandidateDocument.findOne({
      where: { passport_number: { [Op.in]: exactMatchCandidates(passportNo, { uppercase: true }) } },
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
  const emergencyContacts = parseEmergencyContacts(body.emergency_contacts);

  let bulkCreated = null;
  const candidateId = await sequelize.transaction(async transaction => {
    const created = await Candidate.create(
      {
        user_id: userId,
        full_name: fullName,
        phone: body.phone.trim(),
        email: nz(body.email),
        gender: nz(body.gender) || 'Male',
        marital_status: nz(body.marital_status),
        spouse_name: nz(body.spouse_name),
        religion: nz(body.religion),
        language: normalizeLanguage(body.language),
        date_of_birth: nz(body.date_of_birth),
        target_country: nz(body.target_country),
        profession_applied: nz(body.profession_applied),
        source_type: resolvedSourceType,
        agent_id: resolvedAgentId,
        candidate_photo_url: fieldFileUrl(files, 'candidate_photo'),
        consent_video_url: fieldFileUrl(files, 'consent_video', sanitizeVideoUrl(body.consent_video_url)),
        cv_url: fieldFileUrl(files, 'cv_document'),
        emergency_contacts: emergencyContacts ?? null,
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
  const result = bulkCreated ? { ...profile, ...bulkCreated } : profile;

  resolveCandidateNotifyIds(profile, userId)
    .then(userIds => notificationService.pushRealtimeNotification({
      userIds,
      role: 'admin',
      id: `new-${profile.id}`,
      type: 'NEW_CANDIDATE',
      severity: 'info',
      icon: 'person-add-outline',
      title: `New candidate: ${profile.full_name}`,
      subtitle: `${profile.candidate_code} • ${profile.profession_applied || 'General'}`,
      tag: 'New',
      entity: { type: 'candidate', id: profile.id },
    }))
    .catch(() => {});

  return result;
};

exports.updateCandidateDocuments = async (id, userId, body, files = {}) => {
  const cur = await Candidate.findOne({ where: { id, user_id: userId } });
  if (!cur) {
    throw new AppError('Candidate not found', 404);
  }
  if (cur.current_status === 'DEPLOYED') {
    throw new AppError('Candidate is marked as deployed. Profile and documents are locked.', 403);
  }

  const emergencyContacts = parseEmergencyContacts(body.emergency_contacts);

  await cur.update({
    full_name: nz(body.full_name) || cur.full_name,
    phone: nz(body.phone) || cur.phone,
    email: body.email !== undefined ? nz(body.email) : cur.email,
    gender: nz(body.gender) || cur.gender,
    marital_status: body.marital_status !== undefined ? nz(body.marital_status) : cur.marital_status,
    spouse_name: body.spouse_name !== undefined ? nz(body.spouse_name) : cur.spouse_name,
    religion: body.religion !== undefined ? nz(body.religion) : cur.religion,
    language: body.language !== undefined ? normalizeLanguage(body.language) : cur.language,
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
    ...(emergencyContacts !== undefined ? { emergency_contacts: emergencyContacts } : {}),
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

  const updatedProfile = await loadProfile(id);

  resolveCandidateNotifyIds(updatedProfile, userId)
    .then(async userIds => {
      notificationService.pushRealtimeNotification({
        userIds,
        type: 'CANDIDATE_UPDATED',
        severity: 'info',
        icon: 'document-text-outline',
        title: `${updatedProfile.full_name}: profile updated`,
        subtitle: `${updatedProfile.candidate_code} • documents/profile updated`,
        tag: 'Updated',
        entity: { type: 'candidate', id: updatedProfile.id },
      });
      const cleanProfile = await loadCleanProfile(updatedProfile.id);
      if (cleanProfile) emitCandidateProfile(userIds, cleanProfile);
    })
    .catch(() => {});

  return updatedProfile;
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
