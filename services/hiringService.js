const AppError = require('../errors/AppError');
const { fieldFileUrl } = require('../config/uploads');
const { toBool } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const notificationService = require('./notificationService');
const {
  Candidate,
  CandidateHiring,
  CandidateInterviewAttempt,
  Interview,
  Company,
  Agent,
  Op,
  Sequelize,
} = require('../models');

const HIRING_INCLUDE = [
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
];

const HIRING_ATTRS = {
  include: [
    [Sequelize.col('attempt.attempt_number'), 'attempt_number'],
    [Sequelize.col('attempt.interview.title'), 'interview_title'],
    [Sequelize.col('attempt.interview.country'), 'deployment_country'],
    [Sequelize.col('attempt.interview.interview_date'), 'interview_date'],
    [Sequelize.col('attempt.interview.deleted_at'), 'interview_deleted_at'],
    [Sequelize.col('attempt.interview.company.name'), 'company_name'],
    [Sequelize.col('attempt.interview.company.code'), 'company_code'],
  ],
};

const findHiringDetail = id => CandidateHiring.findOne({
  where: { id },
  attributes: HIRING_ATTRS,
  include: HIRING_INCLUDE,
  raw: true,
});

exports.getCandidateHirings = async (candidateId, _userId, query = {}) => {
  const candidate = await Candidate.findByPk(candidateId, {
    attributes: ['id'],
  });
  if (!candidate) {
    throw new AppError('Candidate not found', 404);
  }

  const { page, limit, offset, search } = parsePagination(query);
  const where = { candidate_id: candidateId };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { currency: { [Op.like]: like } },
      { gamca_status: { [Op.like]: like } },
      { duty_hours: { [Op.like]: like } },
      { '$attempt.interview.title$': { [Op.like]: like } },
      { '$attempt.interview.country$': { [Op.like]: like } },
      { '$attempt.interview.company.name$': { [Op.in]: exactMatchCandidates(search) } },
      { '$attempt.interview.company.code$': { [Op.in]: exactMatchCandidates(search, { uppercase: true }) } },
    ];
  }

  const { count: total, rows } = await CandidateHiring.findAndCountAll({
    where,
    attributes: HIRING_ATTRS,
    include: HIRING_INCLUDE,
    paranoid: false,
    subQuery: false,
    distinct: true,
    order: [
      ['hiring_date', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
    raw: true,
  });

  return {
    data: rows.map(r => ({
      ...r,
      is_interview_deleted: Boolean(r.interview_deleted_at),
    })),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createCandidateHiring = async (candidateId, userId, body, files = {}) => {
  const {
    interview_attempt_id, hiring_date, currency, monthly_salary, food_allowance,
    accommodation_allowance, transport_allowance, agency_charge, duty_hours, gamca_status, remarks, mark_deployed,
  } = body;

  const validAttempt = await CandidateInterviewAttempt.findOne({
    where: { id: interview_attempt_id, candidate_id: candidateId },
    include: [
      {
        model: Interview,
        as: 'interview',
        where: { user_id: userId },
        attributes: ['id'],
        required: true,
      },
    ],
  });
  if (!validAttempt) {
    throw new AppError('Interview attempt record not found', 404);
  }

  const ticketUrl = fieldFileUrl(files, 'ticket_doc');
  const created = await CandidateHiring.create({
    candidate_id: Number(candidateId),
    interview_attempt_id: Number(interview_attempt_id),
    hiring_date,
    currency: currency || 'AED',
    monthly_salary: parseFloat(monthly_salary) || 0,
    food_allowance: parseFloat(food_allowance) || 0,
    accommodation_allowance: parseFloat(accommodation_allowance) || 0,
    transport_allowance: parseFloat(transport_allowance) || 0,
    agency_charge: parseFloat(agency_charge) || 0,
    duty_hours: duty_hours || '8 Hours',
    gamca_status: gamca_status || 'PENDING',
    gamca_url: fieldFileUrl(files, 'gamca_doc'),
    interview_form_url: fieldFileUrl(files, 'interview_form'),
    consent_video_url: fieldFileUrl(files, 'consent_video'),
    offer_letter_url: fieldFileUrl(files, 'offer_letter'),
    pcc_url: fieldFileUrl(files, 'pcc_doc'),
    visa_url: fieldFileUrl(files, 'visa_doc'),
    ticket_url: ticketUrl,
    remarks: remarks || null,
  });

  await validAttempt.update({ status: 'SELECTED' });

  const nextCandidateStatus = toBool(mark_deployed) || ticketUrl ? 'DEPLOYED' : 'SELECTED';
  await Candidate.update(
    { current_status: nextCandidateStatus },
    { where: { id: candidateId, user_id: userId } },
  );

  const hiring = await findHiringDetail(created.id);
  const cand = await Candidate.findByPk(candidateId, {
    attributes: ['id', 'full_name', 'agent_id'],
    include: [{ model: Agent, as: 'agent', attributes: ['user_id'], required: false }],
    raw: true,
  });
  const notifyIds = [userId, cand?.['agent.user_id']].filter(Boolean);
  notificationService.pushRealtimeNotification({
    userIds: notifyIds,
    type: nextCandidateStatus === 'DEPLOYED' ? 'CANDIDATE_DEPLOYED' : 'HIRING_CREATED',
    severity: 'info',
    icon: nextCandidateStatus === 'DEPLOYED' ? 'airplane' : 'briefcase-outline',
    title: `${cand?.full_name || 'Candidate'}: ${nextCandidateStatus === 'DEPLOYED' ? 'deployed' : 'hiring added'}`,
    subtitle: `${hiring?.company_name || ''} • GAMCA ${hiring?.gamca_status || 'PENDING'}`.trim(),
    tag: nextCandidateStatus,
    entity: { type: 'candidate', id: Number(candidateId) },
  });
  return hiring;
};

exports.updateCandidateHiring = async (hiringId, userId, body, files = {}) => {
  const existing = await CandidateHiring.findOne({
    where: { id: hiringId },
    include: [
      {
        model: Candidate,
        as: 'candidate',
        where: { user_id: userId },
        attributes: ['id'],
        required: true,
      },
    ],
  });
  if (!existing) {
    throw new AppError('Hiring record not found', 404);
  }

  const {
    hiring_date, currency, monthly_salary, food_allowance, accommodation_allowance,
    transport_allowance, agency_charge, duty_hours, gamca_status, remarks, mark_deployed,
  } = body;

  const ticketUrl = fieldFileUrl(files, 'ticket_doc', existing.ticket_url);

  await existing.update({
    hiring_date: hiring_date || existing.hiring_date,
    currency: currency || existing.currency,
    monthly_salary: monthly_salary !== undefined ? parseFloat(monthly_salary) || 0 : existing.monthly_salary,
    food_allowance: food_allowance !== undefined ? parseFloat(food_allowance) || 0 : existing.food_allowance,
    accommodation_allowance: accommodation_allowance !== undefined ? parseFloat(accommodation_allowance) || 0 : existing.accommodation_allowance,
    transport_allowance: transport_allowance !== undefined ? parseFloat(transport_allowance) || 0 : existing.transport_allowance,
    agency_charge: agency_charge !== undefined ? parseFloat(agency_charge) || 0 : existing.agency_charge,
    duty_hours: duty_hours || existing.duty_hours,
    gamca_status: gamca_status || existing.gamca_status,
    gamca_url: fieldFileUrl(files, 'gamca_doc', existing.gamca_url),
    interview_form_url: fieldFileUrl(files, 'interview_form', existing.interview_form_url),
    consent_video_url: fieldFileUrl(files, 'consent_video', existing.consent_video_url),
    offer_letter_url: fieldFileUrl(files, 'offer_letter', existing.offer_letter_url),
    pcc_url: fieldFileUrl(files, 'pcc_doc', existing.pcc_url),
    visa_url: fieldFileUrl(files, 'visa_doc', existing.visa_url),
    ticket_url: ticketUrl,
    remarks: remarks !== undefined ? remarks : existing.remarks,
  });

  if (toBool(mark_deployed) || ticketUrl) {
    await Candidate.update(
      { current_status: 'DEPLOYED' },
      { where: { id: existing.candidate_id, user_id: userId } },
    );
  }

  const hiring = await findHiringDetail(hiringId);
  const cand = await Candidate.findByPk(existing.candidate_id, {
    attributes: ['id', 'full_name', 'agent_id'],
    include: [{ model: Agent, as: 'agent', attributes: ['user_id'], required: false }],
    raw: true,
  });
  const notifyIds = [userId, cand?.['agent.user_id']].filter(Boolean);
  const deployed = toBool(mark_deployed) || Boolean(ticketUrl);
  notificationService.pushRealtimeNotification({
    userIds: notifyIds,
    type: deployed ? 'CANDIDATE_DEPLOYED' : 'HIRING_UPDATED',
    severity: gamca_status === 'UNFIT' ? 'high' : 'info',
    icon: deployed ? 'airplane' : 'medkit-outline',
    title: `${cand?.full_name || 'Candidate'}: ${deployed ? 'deployed' : 'hiring updated'}`,
    subtitle: `${hiring?.company_name || ''} • GAMCA ${hiring?.gamca_status || 'PENDING'}`.trim(),
    tag: deployed ? 'DEPLOYED' : hiring?.gamca_status || null,
    entity: { type: 'candidate', id: existing.candidate_id },
  });
  return hiring;
};
