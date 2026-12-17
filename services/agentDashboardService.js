const AppError = require('../errors/AppError');
const { toNumber, toIsoTimestamp } = require('../utils/sanitize');
const { resolveUserContext } = require('./accountUserService');
const {
  Agent,
  Candidate,
  CandidateDocument,
  CandidateInterviewAttempt,
  CandidateHiring,
  Interview,
  InterviewSlot,
  Company,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const buildMonthlySeries = monthRows => {
  const byMonth = {};
  monthRows.forEach(r => {
    byMonth[r.ym] = toNumber(r.count);
  });
  const monthly = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthly.push({ month: ym, label: MONTHS[d.getMonth()], count: byMonth[ym] || 0 });
  }
  return monthly;
};

const summarizeCandidateStatuses = statusRows => {
  const stats = { total_candidates: 0, new: 0, interviewing: 0, selected: 0, rejected: 0, deployed: 0 };
  statusRows.forEach(r => {
    stats.total_candidates += toNumber(r.count);
    const key = String(r.current_status).toLowerCase();
    if (stats[key] !== undefined) stats[key] = toNumber(r.count);
  });
  stats.selection_rate = pct(stats.selected + stats.deployed, stats.total_candidates);
  return stats;
};

const getSingleAgentDashboard = async (userOrId, agentId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const agent = await Agent.findOne({
    where: isAdmin ? { id: Number(agentId) } : { id: Number(agentId), user_id: userId },
    attributes: ['id', 'name', 'phone', 'channel_type', 'photo_url', 'created_at'],
    raw: true,
  });
  if (!agent) {
    throw new AppError('Agent not found', 404);
  }

  const candWhere = { agent_id: agent.id };

  const [
    statusRows,
    monthRows,
    countryRows,
    professionRows,
    outcomeRows,
    hiringRow,
    expiryRow,
    consentMissing,
    passportMissing,
    upcomingSlots,
    recentCandidates,
  ] = await Promise.all([
    Candidate.findAll({
      where: candWhere,
      attributes: ['current_status', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['current_status'],
      raw: true,
    }),

    Candidate.findAll({
      where: {
        ...candWhere,
        created_at: { [Op.gte]: sequelize.literal("DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)") },
      },
      attributes: [
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m'), 'ym'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: [Sequelize.literal('ym')],
      raw: true,
    }),

    Candidate.findAll({
      where: { ...candWhere, target_country: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
      attributes: ['target_country', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['target_country'],
      order: [[Sequelize.literal('count'), 'DESC']],
      limit: 6,
      raw: true,
    }),

    Candidate.findAll({
      where: { ...candWhere, profession_applied: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
      attributes: [
        ['profession_applied', 'name'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: ['profession_applied'],
      order: [[Sequelize.literal('count'), 'DESC']],
      limit: 6,
      raw: true,
    }),

    CandidateInterviewAttempt.findAll({
      attributes: [
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('CandidateInterviewAttempt.id')), 'count'],
      ],
      include: [{ model: Candidate, as: 'candidate', where: candWhere, attributes: [], required: true }],
      group: ['CandidateInterviewAttempt.status'],
      raw: true,
    }),

    CandidateHiring.findOne({
      attributes: [
        [Sequelize.fn('COUNT', Sequelize.col('CandidateHiring.id')), 'total'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'PENDING'), 0)"), 'gamca_pending'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'FIT'), 0)"), 'gamca_fit'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'UNFIT'), 0)"), 'gamca_unfit'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.offer_letter_url IS NOT NULL), 0)'), 'offer'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.visa_url IS NOT NULL), 0)'), 'visa'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.ticket_url IS NOT NULL), 0)'), 'ticket'],
      ],
      include: [{ model: Candidate, as: 'candidate', where: candWhere, attributes: [], required: true }],
      raw: true,
    }),

    Candidate.findOne({
      where: { ...candWhere, current_status: { [Op.ne]: 'DEPLOYED' } },
      attributes: [
        [
          sequelize.literal('COALESCE(SUM(documents.passport_expiry IS NOT NULL AND documents.passport_expiry < CURDATE()), 0)'),
          'expired',
        ],
        [
          sequelize.literal(
            'COALESCE(SUM(documents.passport_expiry IS NOT NULL AND documents.passport_expiry >= CURDATE() AND documents.passport_expiry < DATE_ADD(CURDATE(), INTERVAL 6 MONTH)), 0)',
          ),
          'expiring',
        ],
      ],
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
      raw: true,
    }),

    Candidate.count({
      where: { ...candWhere, consent_video_url: null, current_status: { [Op.ne]: 'DEPLOYED' } },
    }),

    Candidate.count({
      where: {
        ...candWhere,
        [Op.or]: [{ '$documents.id$': null }, { '$documents.passport_number$': null }],
      },
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
    }),

    InterviewSlot.findAll({
      where: {
        user_id: userId,
        interview_date: { [Op.gte]: sequelize.literal('CURDATE()') },
      },
      attributes: [
        ['id', 'slot_id'],
        [Sequelize.col('interview.id'), 'id'],
        [Sequelize.col('interview.title'), 'title'],
        [Sequelize.col('interview.country'), 'country'],
        'location',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [sequelize.literal('DATEDIFF(InterviewSlot.interview_date, CURDATE())'), 'days_left'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'candidates'],
      ],
      include: [
        {
          model: Interview,
          as: 'interview',
          attributes: [],
          required: true,
          include: [{ model: Company, as: 'company', attributes: [], required: true }],
        },
        {
          model: CandidateInterviewAttempt,
          as: 'attempts',
          attributes: [],
          required: true,
          include: [{ model: Candidate, as: 'candidate', where: candWhere, attributes: [], required: true }],
        },
      ],
      group: ['InterviewSlot.id'],
      order: [['interview_date', 'ASC']],
      limit: 5,
      subQuery: false,
      raw: true,
    }),

    Candidate.findAll({
      where: candWhere,
      attributes: [
        'id',
        'candidate_code',
        'full_name',
        'phone',
        'profession_applied',
        'target_country',
        'current_status',
        'candidate_photo_url',
        'created_at',
        [Sequelize.col('documents.passport_number'), 'passport_number'],
      ],
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
      order: [['id', 'DESC']],
      limit: 10,
      raw: true,
    }),
  ]);

  const counts = summarizeCandidateStatuses(statusRows);
  const monthly = buildMonthlySeries(monthRows);

  const out = { pending: 0, selected: 0, rejected: 0, absent: 0 };
  outcomeRows.forEach(r => {
    out[String(r.status).toLowerCase()] = toNumber(r.count);
  });
  const decided = out.selected + out.rejected + out.absent;

  const h = hiringRow || {};
  const ex = expiryRow || {};

  return {
    agent,
    counts,
    monthly,
    this_month: monthly[5].count,
    last_month: monthly[4].count,
    country_breakdown: countryRows.map(r => ({ target_country: r.target_country, count: toNumber(r.count) })),
    professions: professionRows.map(r => ({ name: r.name, count: toNumber(r.count) })),
    interview_outcomes: { ...out, total: decided + out.pending, selection_rate: pct(out.selected, decided) },
    upcoming_interviews: upcomingSlots.map(r => ({
      ...r,
      days_left: toNumber(r.days_left),
      candidates: toNumber(r.candidates),
    })),
    hiring: {
      total: toNumber(h.total),
      gamca_pending: toNumber(h.gamca_pending),
      gamca_fit: toNumber(h.gamca_fit),
      gamca_unfit: toNumber(h.gamca_unfit),
      offer: toNumber(h.offer),
      visa: toNumber(h.visa),
      ticket: toNumber(h.ticket),
    },
    compliance: {
      expired_passports: toNumber(ex.expired),
      expiring_passports: toNumber(ex.expiring),
      missing_consent: toNumber(consentMissing),
      missing_passport: toNumber(passportMissing),
    },
    recent_candidates: recentCandidates,
  };
};

const getAllAgentsDashboard = async userOrId => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const agentWhere = isAdmin ? {} : { user_id: userId };
  const [
    totalAgents,
    assignedStatusRows,
    unassignedCount,
    monthRows,
    channelRows,
    agentRows,
    recentCandidates,
  ] = await Promise.all([
    Agent.count({ where: agentWhere }),

    Candidate.findAll({
      where: { user_id: userId, agent_id: { [Op.ne]: null } },
      attributes: ['current_status', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['current_status'],
      raw: true,
    }),

    Candidate.count({ where: { user_id: userId, agent_id: null } }),

    Candidate.findAll({
      where: {
        user_id: userId,
        agent_id: { [Op.ne]: null },
        created_at: { [Op.gte]: sequelize.literal("DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)") },
      },
      attributes: [
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m'), 'ym'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: [Sequelize.literal('ym')],
      raw: true,
    }),

    Agent.findAll({
      where: agentWhere,
      attributes: [
        'channel_type',
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('Agent.id'))), 'agents'],
        [Sequelize.fn('COUNT', Sequelize.col('candidates.id')), 'candidates'],
      ],
      include: [{ model: Candidate, as: 'candidates', attributes: [], required: false }],
      group: ['Agent.channel_type'],
      subQuery: false,
      raw: true,
    }),

    Agent.findAll({
      where: agentWhere,
      attributes: [
        'id',
        'name',
        'phone',
        'channel_type',
        'photo_url',
        'created_at',
        [Sequelize.fn('COUNT', Sequelize.col('candidates.id')), 'total_candidates'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'NEW'), 0)"), 'new'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'INTERVIEWING'), 0)"), 'interviewing'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'SELECTED'), 0)"), 'selected'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'REJECTED'), 0)"), 'rejected'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'DEPLOYED'), 0)"), 'deployed'],
      ],
      include: [{ model: Candidate, as: 'candidates', attributes: [], required: false }],
      group: ['Agent.id'],
      order: [
        [Sequelize.literal('total_candidates'), 'DESC'],
        ['id', 'DESC'],
      ],
      subQuery: false,
      raw: true,
    }),

    Candidate.findAll({
      where: { user_id: userId, agent_id: { [Op.ne]: null } },
      attributes: [
        'id',
        'agent_id',
        'candidate_code',
        'full_name',
        'phone',
        'profession_applied',
        'target_country',
        'current_status',
        'candidate_photo_url',
        'created_at',
        [Sequelize.col('agent.name'), 'agent_name'],
        [Sequelize.col('documents.passport_number'), 'passport_number'],
      ],
      include: [
        { model: Agent, as: 'agent', attributes: [], required: true },
        { model: CandidateDocument, as: 'documents', attributes: [], required: false },
      ],
      order: [['id', 'DESC']],
      limit: 10,
      raw: true,
    }),
  ]);

  const counts = summarizeCandidateStatuses(assignedStatusRows);
  const monthly = buildMonthlySeries(monthRows);

  const agents = agentRows.map(r => {
    const total = toNumber(r.total_candidates);
    const selected = toNumber(r.selected);
    const deployed = toNumber(r.deployed);
    return {
      ...r,
      total_candidates: total,
      new: toNumber(r.new),
      interviewing: toNumber(r.interviewing),
      selected,
      rejected: toNumber(r.rejected),
      deployed,
      selection_rate: pct(selected + deployed, total),
    };
  });

  return {
    summary: {
      total_agents: toNumber(totalAgents),
      active_agents: agents.filter(a => a.total_candidates > 0).length,
      unassigned_candidates: toNumber(unassignedCount),
      ...counts,
    },
    channels: channelRows.map(r => ({
      channel_type: r.channel_type,
      agents: toNumber(r.agents),
      candidates: toNumber(r.candidates),
    })),
    monthly,
    this_month: monthly[5].count,
    last_month: monthly[4].count,
    agents,
    recent_candidates: recentCandidates,
  };
};

exports.getAgentDashboard = async (userOrId, agentId = null) => {
  if (agentId !== undefined && agentId !== null && String(agentId).trim() !== '') {
    const id = Number(agentId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Valid agent id is required', 400);
    }
    return getSingleAgentDashboard(userOrId, id);
  }
  return getAllAgentsDashboard(userOrId);
};

exports.getAppAgentDashboard = async (userOrId, requestedAgentId = null) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  let agent = null;

  if (isAdmin && requestedAgentId !== null && String(requestedAgentId).trim() !== '') {
    const numericId = Number(requestedAgentId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new AppError('Valid agent id is required', 400);
    }
    agent = await Agent.findByPk(numericId, {
      attributes: ['id', 'user_id', 'name', 'phone', 'channel_type'],
      raw: true,
    });
    if (!agent) {
      throw new AppError('Agent not found', 404);
    }
  } else {
    agent = await Agent.findOne({
      where: { user_id: userId },
      attributes: ['id', 'user_id', 'name', 'phone', 'channel_type'],
      raw: true,
    });
    if (!agent) {
      throw new AppError(
        isAdmin ? 'Valid agent_id is required' : 'Agent profile not found for this user',
        isAdmin ? 400 : 404,
      );
    }
    if (
      !isAdmin &&
      requestedAgentId !== null &&
      String(requestedAgentId).trim() !== '' &&
      Number(requestedAgentId) !== Number(agent.id)
    ) {
      throw new AppError('Forbidden: Cannot view another agent dashboard', 403);
    }
  }

  const candWhere =
    agent.user_id && Number(agent.user_id) !== Number(userId)
      ? { [Op.or]: [{ agent_id: agent.id }, { user_id: agent.user_id }] }
      : isAdmin
        ? { agent_id: agent.id }
        : { [Op.or]: [{ agent_id: agent.id }, { user_id: userId }] };

  const [statusRows, countryRows, recentRows] = await Promise.all([
    Candidate.findAll({
      where: candWhere,
      attributes: ['current_status', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['current_status'],
      raw: true,
    }),
    Candidate.findAll({
      where: {
        [Op.and]: [
          candWhere,
          { target_country: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
        ],
      },
      attributes: [
        ['target_country', 'country'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: ['target_country'],
      order: [[Sequelize.literal('count'), 'DESC']],
      raw: true,
    }),
    Candidate.findAll({
      where: candWhere,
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
      limit: 10,
      raw: true,
    }),
  ]);

  const { total_candidates, new: newCount, interviewing, selected, rejected, deployed } =
    summarizeCandidateStatuses(statusRows);

  return {
    agent: {
      id: agent.id,
      name: agent.name,
      code: `AGT-${String(agent.id).padStart(3, '0')}`,
      phone: agent.phone,
      channel_type: agent.channel_type,
    },
    counts: {
      total_candidates,
      new: newCount,
      interviewing,
      selected,
      rejected,
      deployed,
    },
    country_breakdown: countryRows.map(r => ({
      country: r.country,
      count: toNumber(r.count),
    })),
    recent_candidates: recentRows.map(r => ({
      ...r,
      created_at: toIsoTimestamp(r.created_at),
    })),
  };
};
