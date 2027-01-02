const AppError = require('../errors/AppError');
const { fileUrl } = require('../config/uploads');
const { toIsoTimestamp, nz } = require('../utils/sanitize');
const { exactMatchCandidates, exactMatchSqlList } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { createLinkedUser, updateLinkedUser, deleteLinkedUser, resolveUserContext } = require('./accountUserService');
const { pickPermissionFlags } = require('./permissionService');
const { emitUserProfileRefresh } = require('../config/socket');
const {
  Agent,
  Candidate,
  CandidateDocument,
  CandidateEducation,
  CandidateExperience,
  CandidateInterviewAttempt,
  Interview,
  InterviewSlot,
  Company,
  Permission,
  User,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const AGENT_DEFAULT_PERMS = {
  candidate_add: 1,
  candidate_view: 1,
  candidate_edit: 1,
  interview_view: 1,
};

const attachAssignedCandidates = async agents => {
  if (!agents.length) return agents;

  const agentIds = agents.map(a => a.id);
  const userIds = [
    ...new Set(agents.map(a => Number(a.user_id)).filter(id => Number.isInteger(id) && id > 0)),
  ];
  const [candidates, permRows] = await Promise.all([
    Candidate.findAll({
      where: { agent_id: { [Op.in]: agentIds } },
      attributes: [
        'id',
        'agent_id',
        'candidate_code',
        'full_name',
        'phone',
        'email',
        'gender',
        'target_country',
        'profession_applied',
        'current_status',
        'candidate_photo_url',
        'created_at',
        [sequelize.col('documents.passport_number'), 'passport_number'],
      ],
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
      order: [['id', 'DESC']],
      raw: true,
    }),
    userIds.length
      ? Permission.findAll({
          where: { user_id: { [Op.in]: userIds } },
          paranoid: false,
          raw: true,
        })
      : [],
  ]);

  const byAgent = {};
  candidates.forEach(c => {
    (byAgent[c.agent_id] = byAgent[c.agent_id] || []).push(c);
  });
  const permByUser = new Map(permRows.map(p => [Number(p.user_id), p]));

  return agents.map(agent => {
    const { _user_role, ...rest } = agent;
    const assigned = byAgent[agent.id] || [];
    const permissions = pickPermissionFlags(permByUser.get(Number(agent.user_id)));
    return {
      ...rest,
      deleted_at: rest.deleted_at ?? null,
      is_deleted: Boolean(rest.deleted_at),
      email: _user_role === 'agent' ? rest.email : null,
      candidate_count: Number(agent.candidate_count) || 0,
      selected_count: Number(agent.selected_count) || 0,
      candidate_names: assigned.map(c => c.full_name),
      candidates: assigned,
      permissions,
    };
  });
};

exports.listAgents = async (_userOrId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const channelType = nz(query.channel_type);

  const where = {};
  if (channelType && channelType.toUpperCase() !== 'ALL') {
    where.channel_type = channelType.toUpperCase();
  }

  if (search) {
    const allRows = await Agent.findAll({
      where,
      attributes: {
        include: [
          [sequelize.col('user.email'), 'email'],
          [sequelize.col('user.role'), '_user_role'],
          [
            sequelize.literal('(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL)'),
            'candidate_count',
          ],
          [
            sequelize.literal(
              "(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL AND c.current_status IN ('SELECTED', 'DEPLOYED'))",
            ),
            'selected_count',
          ],
        ],
      },
      include: [{ model: User, as: 'user', attributes: [], required: false, paranoid: false }],
      paranoid: false,
      subQuery: false,
      order: [['id', 'DESC']],
      raw: true,
    });
    const enrichedAll = await attachAssignedCandidates(allRows);
    const matched = filterBySearch(enrichedAll, search, [
      'name',
      'phone',
      'email',
      'channel_type',
      item => (item.candidates || []).map(c => `${c.full_name || ''} ${c.candidate_code || ''}`).join(' '),
    ]);
    const pageRows = matched.slice(offset, offset + limit);
    return {
      data: pageRows,
      kpis: {
        total: matched.length,
        candidates: matched.reduce((sum, a) => sum + (Number(a.candidate_count) || 0), 0),
        selected: matched.reduce((sum, a) => sum + (Number(a.selected_count) || 0), 0),
      },
      pagination: buildPaginationMeta(page, limit, matched.length, pageRows.length),
    };
  }

  const [{ count: total, rows }, kpiRow] = await Promise.all([
    Agent.findAndCountAll({
      where,
      attributes: {
        include: [
          [sequelize.col('user.email'), 'email'],
          [sequelize.col('user.role'), '_user_role'],
          [
            sequelize.literal('(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL)'),
            'candidate_count',
          ],
          [
            sequelize.literal(
              "(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL AND c.current_status IN ('SELECTED', 'DEPLOYED'))",
            ),
            'selected_count',
          ],
        ],
      },
      include: [{ model: User, as: 'user', attributes: [], required: false, paranoid: false }],
      paranoid: false,
      subQuery: false,
      distinct: true,
      order: [['id', 'DESC']],
      limit,
      offset,
      raw: true,
    }),
    Agent.findOne({
      where,
      attributes: [
        [Sequelize.fn('COUNT', Sequelize.col('candidates.id')), 'candidates'],
        [
          Sequelize.literal("COALESCE(SUM(candidates.current_status IN ('SELECTED', 'DEPLOYED')), 0)"),
          'selected',
        ],
      ],
      include: [{ model: Candidate, as: 'candidates', attributes: [], required: false }],
      paranoid: false,
      subQuery: false,
      raw: true,
    }),
  ]);

  return {
    data: await attachAssignedCandidates(rows),
    kpis: {
      total,
      candidates: Number(kpiRow?.candidates) || 0,
      selected: Number(kpiRow?.selected) || 0,
    },
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.listAgentCandidates = async (userOrId, query = {}, paramAgentId = null) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const { page, limit, offset, search } = parsePagination(query, 15);
  const requestedAgentId = paramAgentId ?? query.agent_id ?? null;
  const status = nz(query.status) || 'ALL';
  const professionApplied = nz(query.profession_applied);
  const targetCountry = nz(query.target_country);
  const sourceType = nz(query.source_type);

  let scopeWhere;
  if (isAdmin) {
    if (requestedAgentId !== null && String(requestedAgentId).trim() !== '') {
      const numericId = Number(requestedAgentId);
      if (!Number.isInteger(numericId) || numericId <= 0) {
        throw new AppError('Valid agent id is required', 400);
      }
      const agent = await Agent.findByPk(numericId, {
        // attributes: ['id', 'user_id'],
        raw: true,
      });
      if (!agent) {
        throw new AppError('Agent not found', 404);
      }
      scopeWhere =
        agent.user_id && agent.user_id !== userId
          ? { [Op.or]: [{ agent_id: agent.id }, { user_id: agent.user_id }] }
          : { agent_id: agent.id };
    } else {
      scopeWhere = { agent_id: { [Op.ne]: null } };
    }
  } else {
    const ownAgent = await Agent.findOne({
      where: { user_id: userId },
      attributes: ['id'],
      raw: true,
    });
    if (!ownAgent) {
      return {
        data: [],
        kpis: { total: 0, interviewing: 0, selected: 0, deployed: 0 },
        pagination: buildPaginationMeta(page, limit, 0, 0),
      };
    }
    if (
      requestedAgentId !== null &&
      String(requestedAgentId).trim() !== '' &&
      Number(requestedAgentId) !== ownAgent.id
    ) {
      throw new AppError('Forbidden: Cannot view another agent candidates', 403);
    }
    scopeWhere = { [Op.or]: [{ agent_id: ownAgent.id }, { user_id: userId }] };
  }

  const baseClauses = [scopeWhere];
  if (professionApplied && professionApplied.toUpperCase() !== 'ALL') {
    baseClauses.push({ profession_applied: professionApplied });
  }
  if (targetCountry && targetCountry.toUpperCase() !== 'ALL') {
    baseClauses.push({ target_country: targetCountry });
  }
  if (sourceType && sourceType.toUpperCase() !== 'ALL') {
    baseClauses.push({ source_type: sourceType.toUpperCase() });
  }
  const baseWhere = baseClauses.length === 1 ? baseClauses[0] : { [Op.and]: baseClauses };
  const hasStatusFilter = status.toUpperCase() !== 'ALL';
  const where = hasStatusFilter
    ? { [Op.and]: [...baseClauses, { current_status: status.toUpperCase() }] }
    : baseWhere;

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
      'full_name', 'phone', 'candidate_code', 'email',
      'profession_applied', 'target_country', 'agent_name', 'passport_number',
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

exports.getAgentCandidateById = async (candidateId, userOrId) => {
  const numericId = Number(candidateId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid candidate id is required', 400);
  }

  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const candidate = await Candidate.findByPk(numericId, {
    attributes: [
      'id',
      'user_id',
      'agent_id',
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
      'created_at',
    ],
    include: [{ model: Agent, as: 'agent', attributes: [], required: false }],
    raw: true,
  });
  if (!candidate) {
    throw new AppError('Candidate not found', 404);
  }

  if (!isAdmin) {
    const ownAgent = await Agent.findOne({
      where: { user_id: userId },
      attributes: ['id'],
      raw: true,
    });
    if (!ownAgent) {
      throw new AppError('Forbidden: Agent access required', 403);
    }
    const belongsToAgent =
      Number(candidate.agent_id) === Number(ownAgent.id) ||
      Number(candidate.user_id) === Number(userId);
    if (!belongsToAgent) {
      throw new AppError('Candidate not found', 404);
    }
  }

  const [doc, educationCount, experienceCount, attemptRows] = await Promise.all([
    CandidateDocument.findOne({
      where: { candidate_id: candidate.id },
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
      raw: true,
    }),
    CandidateEducation.count({ where: { candidate_id: candidate.id } }),
    CandidateExperience.count({ where: { candidate_id: candidate.id } }),
    CandidateInterviewAttempt.findAll({
      where: { candidate_id: candidate.id },
      attributes: [
        'id',
        'interview_id',
        'status',
        'offer_accepted',
        [Sequelize.col('interview.title'), 'interview_title'],
        [Sequelize.col('interview.country'), 'country'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [
          Sequelize.fn(
            'DATE_FORMAT',
            Sequelize.fn('COALESCE', Sequelize.col('slot.interview_date'), Sequelize.col('interview.interview_date')),
            '%Y-%m-%d',
          ),
          'interview_date',
        ],
      ],
      include: [
        {
          model: Interview,
          as: 'interview',
          attributes: [],
          required: true,
          include: [{ model: Company, as: 'company', attributes: [], required: true }],
        },
        { model: InterviewSlot, as: 'slot', attributes: [], required: false },
      ],
      order: [
        [Sequelize.col('interview.interview_date'), 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    }),
  ]);

  const interviews = attemptRows.map(row => ({
    id: row.interview_id,
    company_name: row.company_name,
    interview_title: row.interview_title,
    country: row.country,
    interview_date: toIsoTimestamp(row.interview_date),
    status: row.status,
    offer_accepted: Boolean(row.offer_accepted),
  }));

  return {
    id: candidate.id,
    candidate_code: candidate.candidate_code,
    full_name: candidate.full_name,
    phone: candidate.phone,
    email: candidate.email,
    gender: candidate.gender,
    marital_status: candidate.marital_status ?? null,
    spouse_name: candidate.spouse_name ?? null,
    religion: candidate.religion ?? null,
    language: candidate.language ?? null,
    date_of_birth: candidate.date_of_birth,
    target_country: candidate.target_country,
    profession_applied: candidate.profession_applied,
    current_status: candidate.current_status,
    source_type: candidate.source_type,
    agent_name: candidate.agent_name || null,
    candidate_photo_url: candidate.candidate_photo_url,
    consent_video_url: candidate.consent_video_url,
    cv_url: candidate.cv_url,
    emergency_contacts: candidate.emergency_contacts ?? null,
    created_at: toIsoTimestamp(candidate.created_at),
    documents: doc || null,
    interviews,
    documents_status: {
      passport: Boolean(doc && (doc.passport_number || doc.front_image_url || doc.back_image_url || doc.passport_pdf_url)),
      cv: Boolean(candidate.cv_url),
      consent_video: Boolean(candidate.consent_video_url),
      education: educationCount > 0,
      experience: experienceCount > 0,
    },
  };
};

exports.createAgent = async (_userOrId, body, file) => {
  return sequelize.transaction(async transaction => {
    const accountUser = await createLinkedUser(transaction, {
      name: body.name,
      email: body.email,
      password: body.password,
      role: 'agent',
      roleId: 3,
      defaultPermissions: AGENT_DEFAULT_PERMS,
    });

    const agent = await Agent.create(
      {
        user_id: accountUser.id,
        name: body.name.trim(),
        phone: body.phone.trim(),
        channel_type: body.channel_type || 'AGENT',
        photo_url: fileUrl(file),
      },
      { transaction },
    );

    return {
      ...agent.get({ plain: true }),
      email: accountUser.email,
      role: accountUser.role,
      role_id: accountUser.role_id,
    };
  });
};

exports.updateAgent = async (id, userOrId, body, file) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const existing = await Agent.findOne({ where: isAdmin ? { id } : { id, user_id: userId } });
  if (!existing) {
    throw new AppError('Agent not found', 404);
  }
  if (!body.name || !body.phone) {
    throw new AppError('Agent name and phone are required', 400);
  }

  const updated = await sequelize.transaction(async transaction => {
    const accountUser = await updateLinkedUser(transaction, existing.user_id, {
      name: body.name,
      email: body.email,
      password: body.password,
      role: 'agent',
      roleId: 3,
      defaultPermissions: AGENT_DEFAULT_PERMS,
    });

    await existing.update(
      {
        user_id: accountUser ? accountUser.id : existing.user_id,
        name: body.name.trim(),
        phone: body.phone.trim(),
        channel_type: body.channel_type || existing.channel_type,
        photo_url: file ? fileUrl(file) : existing.photo_url,
      },
      { transaction },
    );

    return {
      ...existing.get({ plain: true }),
      email: accountUser?.email || null,
    };
  });

  emitUserProfileRefresh([updated.user_id]).catch(() => {});
  return updated;
};

exports.deleteAgent = async (id, userOrId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  await sequelize.transaction(async transaction => {
    const existing = await Agent.findOne({
      where: isAdmin ? { id } : { id, user_id: userId },
      transaction,
    });
    if (!existing) {
      throw new AppError('Agent not found', 404);
    }
    const linkedUserId = existing.user_id;
    await existing.destroy({ transaction });
    await Candidate.update(
      { agent_id: null },
      { where: { agent_id: id }, transaction },
    );
    await deleteLinkedUser(transaction, linkedUserId, 'agent');
  });
  return Number(id);
};
