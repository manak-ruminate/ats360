const AppError = require('../errors/AppError');
const { fieldFileUrl } = require('../config/uploads');
const { toBool, nz } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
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
    [Sequelize.col('attempt.deleted_at'), 'attempt_deleted_at'],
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
    const allRows = await CandidateHiring.findAll({
      where,
      attributes: HIRING_ATTRS,
      include: HIRING_INCLUDE,
      paranoid: false,
      subQuery: false,
      order: [
        ['hiring_date', 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    });
    const matched = filterBySearch(allRows, search, [
      'currency', 'gamca_status', 'pre_medical_status', 'duty_hours', 'remarks',
      'interview_title', 'deployment_country', 'company_name', 'company_code',
    ]);
    const pageRows = matched.slice(offset, offset + limit);
    return {
      data: pageRows.map(r => ({
        ...r,
        is_interview_deleted: Boolean(r.interview_deleted_at || r.attempt_deleted_at),
      })),
      pagination: buildPaginationMeta(page, limit, matched.length, pageRows.length),
    };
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
      is_interview_deleted: Boolean(r.interview_deleted_at || r.attempt_deleted_at),
    })),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

const resolveDocValue = (files, fieldNames, bodyVal, fallback = null) => {
  for (const field of fieldNames) {
    const uploaded = fieldFileUrl(files, field);
    if (uploaded) return uploaded;
  }
  return bodyVal !== undefined ? nz(bodyVal) : fallback;
};

exports.createCandidateHiring = async (candidateId, userId, body, files = {}) => {
  const {
    interview_attempt_id, hiring_date, currency, monthly_salary,
    food_provided, food_allowance, accommodation_provided, accommodation_allowance,
    transport_provided, transport_allowance, agency_charge, duty_hours, gamca_status,
    remarks, mark_deployed, deployed, pre_medical_statu, pre_medical_status,
    stamped_visa, immigration_clearance, siged_affidavit, signed_affidavit,
    signed_undertaking, signed_undertaking_eng_hindi,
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
  const isDeployed = deployed !== undefined
    ? (toBool(deployed) ? 1 : 0)
    : (toBool(mark_deployed) || Boolean(ticketUrl) ? 1 : 0);
  const preMedicalVal = nz(pre_medical_status ?? pre_medical_statu);

  const created = await CandidateHiring.create({
    candidate_id: Number(candidateId),
    interview_attempt_id: Number(interview_attempt_id),
    hiring_date,
    currency: currency || 'AED',
    monthly_salary: parseFloat(monthly_salary) || 0,
    food_provided: toBool(food_provided) ? 1 : 0,
    food_allowance: parseFloat(food_allowance) || 0,
    accommodation_provided: toBool(accommodation_provided) ? 1 : 0,
    accommodation_allowance: parseFloat(accommodation_allowance) || 0,
    transport_provided: toBool(transport_provided) ? 1 : 0,
    transport_allowance: parseFloat(transport_allowance) || 0,
    agency_charge: parseFloat(agency_charge) || 0,
    duty_hours: duty_hours || '8 Hours',
    gamca_status: gamca_status || 'PENDING',
    gamca_url: fieldFileUrl(files, 'gamca_doc'),
    interview_form_url: resolveDocValue(files, ['interview_form'], body.interview_form_url ?? body.interview_form),
    consent_video_url: fieldFileUrl(files, 'consent_video'),
    offer_letter_url: resolveDocValue(files, ['offer_letter'], body.offer_letter_url ?? body.offer_letter),
    pcc_url: fieldFileUrl(files, 'pcc_doc'),
    visa_url: fieldFileUrl(files, 'visa_doc'),
    ticket_url: ticketUrl,
    stamped_visa: resolveDocValue(files, ['stamped_visa'], stamped_visa),
    immigration_clearance: resolveDocValue(files, ['immigration_clearance'], immigration_clearance),
    siged_affidavit: resolveDocValue(files, ['siged_affidavit', 'signed_affidavit'], siged_affidavit ?? signed_affidavit),
    signed_undertaking: resolveDocValue(files, ['signed_undertaking'], signed_undertaking),
    signed_undertaking_eng_hindi: resolveDocValue(files, ['signed_undertaking_eng_hindi'], signed_undertaking_eng_hindi),
    deployed: isDeployed,
    pre_medical_status: preMedicalVal,
    remarks: remarks || null,
  });

  await validAttempt.update({ status: 'SELECTED' });

  const nextCandidateStatus = isDeployed ? 'DEPLOYED' : 'SELECTED';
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
    hiring_date, currency, monthly_salary,
    food_provided, food_allowance, accommodation_provided, accommodation_allowance,
    transport_provided, transport_allowance, agency_charge, duty_hours, gamca_status, remarks,
    mark_deployed, deployed, pre_medical_statu, pre_medical_status,
    stamped_visa, immigration_clearance, siged_affidavit, signed_affidavit,
    signed_undertaking, signed_undertaking_eng_hindi,
  } = body;

  const ticketUrl = fieldFileUrl(files, 'ticket_doc', existing.ticket_url);
  const rawAffidavitBody = siged_affidavit !== undefined ? siged_affidavit : signed_affidavit;
  const rawPreMedical = pre_medical_status !== undefined ? pre_medical_status : pre_medical_statu;
  const nextDeployed = deployed !== undefined
    ? (toBool(deployed) ? 1 : 0)
    : (toBool(mark_deployed) || Boolean(files.ticket_doc?.[0]) ? 1 : Number(existing.deployed ?? 0));

  await existing.update({
    hiring_date: hiring_date || existing.hiring_date,
    currency: currency || existing.currency,
    monthly_salary: monthly_salary !== undefined ? parseFloat(monthly_salary) || 0 : existing.monthly_salary,
    food_provided: food_provided !== undefined ? (toBool(food_provided) ? 1 : 0) : Number(existing.food_provided ?? 0),
    food_allowance: food_allowance !== undefined ? parseFloat(food_allowance) || 0 : existing.food_allowance,
    accommodation_provided: accommodation_provided !== undefined ? (toBool(accommodation_provided) ? 1 : 0) : Number(existing.accommodation_provided ?? 0),
    accommodation_allowance: accommodation_allowance !== undefined ? parseFloat(accommodation_allowance) || 0 : existing.accommodation_allowance,
    transport_provided: transport_provided !== undefined ? (toBool(transport_provided) ? 1 : 0) : Number(existing.transport_provided ?? 0),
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
    stamped_visa: resolveDocValue(files, ['stamped_visa'], stamped_visa, existing.stamped_visa),
    immigration_clearance: resolveDocValue(files, ['immigration_clearance'], immigration_clearance, existing.immigration_clearance),
    siged_affidavit: resolveDocValue(files, ['siged_affidavit', 'signed_affidavit'], rawAffidavitBody, existing.siged_affidavit),
    signed_undertaking: resolveDocValue(files, ['signed_undertaking'], signed_undertaking, existing.signed_undertaking),
    signed_undertaking_eng_hindi: resolveDocValue(files, ['signed_undertaking_eng_hindi'], signed_undertaking_eng_hindi, existing.signed_undertaking_eng_hindi),
    deployed: nextDeployed,
    pre_medical_status: rawPreMedical !== undefined ? nz(rawPreMedical) : existing.pre_medical_status,
    remarks: remarks !== undefined ? remarks : existing.remarks,
  });

  const markDeployedNow = deployed !== undefined
    ? nextDeployed === 1
    : (nextDeployed === 1 || toBool(mark_deployed) || Boolean(ticketUrl));
  if (markDeployedNow) {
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
  notificationService.pushRealtimeNotification({
    userIds: notifyIds,
    type: markDeployedNow ? 'CANDIDATE_DEPLOYED' : 'HIRING_UPDATED',
    severity: gamca_status === 'UNFIT' ? 'high' : 'info',
    icon: markDeployedNow ? 'airplane' : 'medkit-outline',
    title: `${cand?.full_name || 'Candidate'}: ${markDeployedNow ? 'deployed' : 'hiring updated'}`,
    subtitle: `${hiring?.company_name || ''} • GAMCA ${hiring?.gamca_status || 'PENDING'}`.trim(),
    tag: markDeployedNow ? 'DEPLOYED' : hiring?.gamca_status || null,
    entity: { type: 'candidate', id: existing.candidate_id },
  });
  return hiring;
};
