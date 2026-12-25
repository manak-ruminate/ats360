const AppError = require('../errors/AppError');
const { fileUrl } = require('../config/uploads');
const { toIsoTimestamp, nz } = require('../utils/sanitize');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createLinkedUser, updateLinkedUser, deleteLinkedUser, resolveUserContext } = require('./accountUserService');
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
  const candidates = await Candidate.findAll({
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
  });

  const byAgent = {};
  candidates.forEach(c => {
    (byAgent[c.agent_id] = byAgent[c.agent_id] || []).push(c);
  });

  return agents.map(agent => {
    const { _user_role, ...rest } = agent;
    const assigned = byAgent[agent.id] || [];
    return {
      ...rest,
      email: _user_role === 'agent' ? rest.email : null,
      candidate_count: Number(agent.candidate_count) || 0,
      selected_count: Number(agent.selected_count) || 0,
      candidate_names: assigned.map(c => c.full_name),
      candidates: assigned,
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
    const like = `%${search}%`;
    const esc = sequelize.escape(like);
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { phone: { [Op.like]: like } },
      { channel_type: { [Op.like]: like } },
      sequelize.literal(
        `EXISTS (SELECT 1 FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL AND (c.full_name LIKE ${esc} OR c.candidate_code LIKE ${esc}))`,
      ),
    ];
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
      include: [{ model: User, as: 'user', attributes: [], required: false }],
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
  const status = (query.status || 'ALL').trim();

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

  const andClauses = [scopeWhere];
  if (status && status !== 'ALL') {
    andClauses.push({ current_status: status });
  }
  if (search) {
    const like = `%${search}%`;
    andClauses.push({
      [Op.or]: [
        { full_name: { [Op.like]: like } },
        { phone: { [Op.like]: like } },
        { candidate_code: { [Op.like]: like } },
        { profession_applied: { [Op.like]: like } },
        { target_country: { [Op.like]: like } },
      ],
    });
  }

  const { count: total, rows } = await Candidate.findAndCountAll({
    where: andClauses.length === 1 ? andClauses[0] : { [Op.and]: andClauses },
    attributes: [
      'id',
      'full_name',
      'candidate_code',
      'phone',
      'current_status',
      'profession_applied',
      'target_country',
      'candidate_photo_url',
      'created_at',
    ],
    order: [['id', 'DESC']],
    limit,
    offset,
    raw: true,
  });

  const data = rows.map(row => ({
    ...row,
    created_at: toIsoTimestamp(row.created_at),
  }));

  return {
    data,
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
      'full_name',
      'candidate_code',
      'phone',
      'current_status',
      'profession_applied',
      'target_country',
      'candidate_photo_url',
      'cv_url',
      'consent_video_url',
      'created_at',
    ],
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
      attributes: ['passport_number', 'front_image_url', 'back_image_url', 'passport_pdf_url'],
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
    full_name: candidate.full_name,
    candidate_code: candidate.candidate_code,
    phone: candidate.phone,
    current_status: candidate.current_status,
    profession_applied: candidate.profession_applied,
    target_country: candidate.target_country,
    candidate_photo_url: candidate.candidate_photo_url,
    created_at: toIsoTimestamp(candidate.created_at),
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

  return sequelize.transaction(async transaction => {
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
