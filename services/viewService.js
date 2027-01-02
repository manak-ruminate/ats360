const AppError = require('../errors/AppError');
const { toNumber } = require('../utils/sanitize');
const { resolveUserContext } = require('./accountUserService');
const {
  Candidate,
  CandidateDocument,
  CandidateEducation,
  CandidateExperience,
  CandidateIdDocument,
  CandidateInterviewAttempt,
  CandidateHiring,
  Agent,
  Company,
  Interview,
  InterviewSlot,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const tally = (rows, key = 'current_status') => {
  const t = { total: 0 };
  rows.forEach(r => {
    const k = String(r[key]).toLowerCase();
    t[k] = toNumber(r.count);
    t.total += toNumber(r.count);
  });
  return t;
};

exports.getCandidateView = async (id, userOrId) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid candidate id is required', 400);
  }

  const { userId, isAdmin } = await resolveUserContext(userOrId);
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

  const candidate = await Candidate.findOne({
    where,
    attributes: {
      include: [
        [Sequelize.col('agent.name'), 'agent_name'],
        [Sequelize.col('agent.phone'), 'agent_phone'],
        [Sequelize.col('agent.photo_url'), 'agent_photo_url'],
      ],
    },
    include: [{ model: Agent, as: 'agent', attributes: [], required: false }],
    raw: true,
  });
  if (!candidate) throw new AppError('Candidate not found', 404);

  const [documents, education, experience, idDocuments, interviews, hirings] = await Promise.all([
    CandidateDocument.findOne({ where: { candidate_id: candidate.id }, raw: true }),
    CandidateEducation.findAll({ where: { candidate_id: candidate.id }, order: [['id', 'DESC']], raw: true }),
    CandidateExperience.findAll({ where: { candidate_id: candidate.id }, order: [['id', 'DESC']], raw: true }),
    CandidateIdDocument.findAll({ where: { candidate_id: candidate.id }, order: [['id', 'DESC']], raw: true }),
    CandidateInterviewAttempt.findAll({
      where: { candidate_id: candidate.id },
      attributes: [
        'id',
        'interview_id',
        'slot_id',
        'attempt_number',
        'status',
        'offer_accepted',
        'remarks',
        'deleted_at',
        [Sequelize.col('interview.title'), 'interview_title'],
        [Sequelize.col('interview.country'), 'country'],
        [Sequelize.col('interview.deleted_at'), 'interview_deleted_at'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [Sequelize.col('interview.company.code'), 'company_code'],
      ],
      include: [
        {
          model: Interview,
          as: 'interview',
          attributes: [],
          required: true,
          paranoid: false,
          include: [{ model: Company, as: 'company', attributes: [], required: true, paranoid: false }],
        },
      ],
      paranoid: false,
      order: [
        [Sequelize.col('interview.interview_date'), 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    }),
    CandidateHiring.findAll({
      where: { candidate_id: candidate.id },
      attributes: {
        include: [
          [Sequelize.fn('DATE_FORMAT', Sequelize.col('CandidateHiring.hiring_date'), '%Y-%m-%d'), 'hiring_date'],
          [Sequelize.col('attempt.attempt_number'), 'attempt_number'],
          [Sequelize.col('attempt.deleted_at'), 'attempt_deleted_at'],
          [Sequelize.col('attempt.interview.title'), 'interview_title'],
          [Sequelize.col('attempt.interview.country'), 'deployment_country'],
          [Sequelize.col('attempt.interview.deleted_at'), 'interview_deleted_at'],
          [Sequelize.col('attempt.interview.company.name'), 'company_name'],
          [Sequelize.col('attempt.interview.company.code'), 'company_code'],
        ],
      },
      include: [
        {
          model: CandidateInterviewAttempt,
          as: 'attempt',
          attributes: [],
          required: true,
          paranoid: false,
          include: [
            {
              model: Interview,
              as: 'interview',
              attributes: [],
              required: true,
              paranoid: false,
              include: [{ model: Company, as: 'company', attributes: [], required: true, paranoid: false }],
            },
          ],
        },
      ],
      paranoid: false,
      order: [
        ['hiring_date', 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    }),
  ]);

  return {
    ...candidate,
    documents: documents || null,
    education,
    experience,
    id_documents: idDocuments,
    interviews: interviews.map(i => ({ ...i, is_deleted: Boolean(i.deleted_at || i.interview_deleted_at) })),
    hirings: hirings.map(h => ({ ...h, is_interview_deleted: Boolean(h.interview_deleted_at || h.attempt_deleted_at) })),
  };
};

exports.getAgentView = async (id, userOrId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const agent = await Agent.findOne({
    where: isAdmin ? { id } : { id, user_id: userId },
    raw: true,
  });
  if (!agent) throw new AppError('Agent not found', 404);

  const candWhere = { agent_id: agent.id };
  const [candidates, statusRows] = await Promise.all([
    Candidate.findAll({
      where: candWhere,
      attributes: [
        'id', 'full_name', 'candidate_code', 'phone', 'profession_applied',
        'target_country', 'current_status', 'candidate_photo_url',
      ],
      order: [['id', 'DESC']],
      limit: 100,
      raw: true,
    }),
    Candidate.findAll({
      where: candWhere,
      attributes: [
        'current_status',
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: ['current_status'],
      raw: true,
    }),
  ]);

  return { ...agent, stats: tally(statusRows), candidates };
};

exports.getCompanyView = async (id, userOrId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const company = await Company.findOne({
    where: isAdmin ? { id } : { id, user_id: userId },
    raw: true,
  });
  if (!company) throw new AppError('Company not found', 404);

  const interviewWhere = { company_id: company.id };
  const [drives, outcomeRows, selected] = await Promise.all([
    Interview.findAll({
      where: interviewWhere,
      attributes: [
        'id',
        'title',
        'country',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'assigned'],
        [Sequelize.literal("COALESCE(SUM(attempts.status = 'SELECTED'), 0)"), 'selected'],
      ],
      include: [{ model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false }],
      group: ['Interview.id'],
      order: [['interview_date', 'DESC']],
      limit: 50,
      subQuery: false,
      raw: true,
    }),
    CandidateInterviewAttempt.findAll({
      attributes: [
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('CandidateInterviewAttempt.id')), 'count'],
      ],
      include: [
        {
          model: Interview,
          as: 'interview',
          where: interviewWhere,
          attributes: [],
          required: true,
        },
      ],
      group: ['CandidateInterviewAttempt.status'],
      raw: true,
    }),
    Candidate.findAll({
      attributes: [
        [Sequelize.fn('DISTINCT', Sequelize.col('Candidate.id')), 'id'],
        'full_name',
        'candidate_code',
        'profession_applied',
        'current_status',
        'candidate_photo_url',
      ],
      include: [
        {
          model: CandidateInterviewAttempt,
          as: 'interview_attempts',
          where: { status: 'SELECTED' },
          attributes: [],
          required: true,
          include: [
            {
              model: Interview,
              as: 'interview',
              where: interviewWhere,
              attributes: [],
              required: true,
            },
          ],
        },
      ],
      order: [['id', 'DESC']],
      limit: 100,
      subQuery: false,
      raw: true,
    }),
  ]);

  return {
    ...company,
    drive_count: drives.length,
    stats: tally(outcomeRows, 'status'),
    interviews: drives.map(d => ({
      ...d,
      assigned: toNumber(d.assigned),
      selected: toNumber(d.selected),
    })),
    selected_candidates: selected,
  };
};

exports.getInterviewView = async (id, _userId) => {
  const interview = await Interview.findOne({
    where: { id },
    attributes: [
      'id',
      'company_id',
      'title',
      'country',
      'deleted_at',
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
      [sequelize.literal('DATEDIFF(Interview.interview_date, CURDATE())'), 'days_left'],
      [Sequelize.col('company.name'), 'company_name'],
      [Sequelize.col('company.code'), 'company_code'],
    ],
    include: [{ model: Company, as: 'company', attributes: [], required: true, paranoid: false }],
    paranoid: false,
    raw: true,
  });
  if (!interview) throw new AppError('Interview drive not found', 404);

  const isDeleted = Boolean(interview.deleted_at);
  const [attempts, rawSlots] = await Promise.all([
    CandidateInterviewAttempt.findAll({
      where: { interview_id: interview.id },
      attributes: [
        'id',
        'interview_id',
        'candidate_id',
        'slot_id',
        'attempt_number',
        'status',
        'offer_accepted',
        'remarks',
        [Sequelize.col('candidate.full_name'), 'full_name'],
        [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
        [Sequelize.col('candidate.phone'), 'phone'],
        [Sequelize.col('candidate.profession_applied'), 'profession_applied'],
        [Sequelize.col('candidate.candidate_photo_url'), 'candidate_photo_url'],
        [Sequelize.col('slot.location'), 'slot_location'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('slot.interview_date'), '%Y-%m-%d'), 'slot_date'],
      ],
      include: [
        { model: Candidate, as: 'candidate', attributes: [], required: true },
        { model: InterviewSlot, as: 'slot', attributes: [], required: false, paranoid: false },
      ],
      paranoid: !isDeleted,
      order: [
        [Sequelize.col('slot.interview_date'), 'ASC'],
        ['id', 'ASC'],
      ],
      raw: true,
    }),
    InterviewSlot.findAll({
      where: { interview_id: interview.id },
      attributes: [
        'id',
        'interview_id',
        'location',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
      ],
      paranoid: !isDeleted,
      order: [['interview_date', 'ASC'], ['id', 'ASC']],
      raw: true,
    }),
  ]);

  const formattedAttempts = attempts.map(a => ({
    ...a,
    offer_accepted: Boolean(a.offer_accepted),
  }));

  const stats = { total: formattedAttempts.length, pending: 0, selected: 0, rejected: 0, absent: 0 };
  const attemptsBySlot = {};
  formattedAttempts.forEach(a => {
    const key = String(a.status).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(stats, key)) {
      stats[key] += 1;
    }
    if (a.slot_id) {
      (attemptsBySlot[a.slot_id] = attemptsBySlot[a.slot_id] || []).push(a);
    }
  });

  const slots = rawSlots.map(slot => {
    const slotAttempts = attemptsBySlot[slot.id] || [];
    return {
      ...slot,
      candidate_count: slotAttempts.length,
      attempts: slotAttempts,
    };
  });

  return {
    ...interview,
    is_deleted: isDeleted,
    days_left: toNumber(interview.days_left),
    stats,
    slots,
    attempts: formattedAttempts,
  };
};
