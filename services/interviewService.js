const AppError = require('../errors/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { toBool } = require('../utils/sanitize');
const {
  Interview,
  InterviewSlot,
  CandidateInterviewAttempt,
  Candidate,
  Company,
  MasterOption,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

const attachSlots = async rows => {
  if (!rows.length) return rows;
  const slots = await InterviewSlot.findAll({
    where: { interview_id: { [Op.in]: rows.map(r => r.id) } },
    attributes: [
      'id',
      'interview_id',
      'location',
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
      [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'candidate_count'],
    ],
    include: [{ model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false }],
    group: ['InterviewSlot.id'],
    order: [['interview_date', 'ASC']],
    raw: true,
  });

  const byInterview = {};
  slots.forEach(s => {
    (byInterview[s.interview_id] = byInterview[s.interview_id] || []).push({
      ...s,
      candidate_count: Number(s.candidate_count) || 0,
    });
  });

  return rows.map(r => ({ ...r, slots: byInterview[r.id] || [] }));
};

const assignCandidates = async (transaction, userId, interviewId, slotId, candidateIds) => {
  let assigned = 0;
  for (const raw of candidateIds || []) {
    const candidateId = Number(raw);
    const candidate = await Candidate.findOne({
      where: { id: candidateId, user_id: userId },
      attributes: ['id', 'current_status'],
      transaction,
    });
    if (!candidate) continue;

    await CandidateInterviewAttempt.destroy({
      where: { candidate_id: candidateId, deleted_at: { [Op.ne]: null } },
      force: true,
      paranoid: false,
      transaction,
    });

    const [, created] = await CandidateInterviewAttempt.findOrCreate({
      where: { candidate_id: candidateId },
      defaults: {
        interview_id: interviewId,
        candidate_id: candidateId,
        slot_id: slotId || null,
        status: 'PENDING',
      },
      transaction,
    });

    if (created) {
      assigned++;
      if (candidate.current_status === 'NEW') {
        await candidate.update({ current_status: 'INTERVIEWING' }, { transaction });
      }
    }
  }
  return assigned;
};

exports.assignCandidateToTodaysInterview = async (userId, candidateId, country) => {
  if (!country) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const slot = await InterviewSlot.findOne({
    where: { user_id: userId, interview_date: today },
    include: [
      {
        model: Interview,
        as: 'interview',
        where: { country },
        attributes: ['id'],
        required: true,
      },
    ],
  });
  if (!slot) return 0;

  return sequelize.transaction(transaction => (
    assignCandidates(transaction, userId, slot.interview_id, slot.id, [candidateId])
  ));
};

exports.listInterviews = async (userId, query) => {
  const { page, limit, offset, search } = parsePagination(query);

  const where = { user_id: userId };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { title: { [Op.like]: like } },
      { country: { [Op.like]: like } },
      { '$company.name$': { [Op.like]: like } },
      sequelize.literal(
        `EXISTS (SELECT 1 FROM interview_slots s WHERE s.interview_id = Interview.id AND s.deleted_at IS NULL AND s.location LIKE ${sequelize.escape(like)})`,
      ),
    ];
  }

  const total = await Interview.count({
    where,
    include: [{ model: Company, as: 'company', attributes: [], required: true }],
  });

  const rows = await Interview.findAll({
    where,
    attributes: {
      include: [
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'total_candidates'],
        [
          Sequelize.literal("SUM(CASE WHEN attempts.status = 'SELECTED' THEN 1 ELSE 0 END)"),
          'selected_count',
        ],
      ],
    },
    include: [
      { model: Company, as: 'company', attributes: [], required: true },
      { model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false },
    ],
    group: ['Interview.id'],
    subQuery: false,
    order: [
      ['interview_date', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
    raw: true,
  });

  const formatted = rows.map(r => ({
    ...r,
    total_candidates: Number(r.total_candidates) || 0,
    selected_count: Number(r.selected_count) || 0,
  }));

  return {
    data: await attachSlots(formatted),
    pagination: buildPaginationMeta(page, limit, total, formatted.length),
  };
};

exports.getInterviewById = async (id, userId) => {
  const interview = await Interview.findOne({
    where: { id, user_id: userId },
    attributes: {
      include: [
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
      ],
    },
    include: [{ model: Company, as: 'company', attributes: [], required: true }],
    raw: true,
  });
  if (!interview) {
    throw new AppError('Interview drive not found', 404);
  }

  const attempts = await CandidateInterviewAttempt.findAll({
    where: { interview_id: id },
    attributes: {
      include: [
        [Sequelize.col('candidate.full_name'), 'full_name'],
        [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
        [Sequelize.col('candidate.phone'), 'phone'],
        [Sequelize.col('candidate.profession_applied'), 'profession_applied'],
        [Sequelize.col('candidate.candidate_photo_url'), 'candidate_photo_url'],
        [Sequelize.col('slot.location'), 'slot_location'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('slot.interview_date'), '%Y-%m-%d'), 'slot_date'],
      ],
    },
    include: [
      { model: Candidate, as: 'candidate', attributes: [], required: true },
      { model: InterviewSlot, as: 'slot', attributes: [], required: false },
    ],
    order: [
      [Sequelize.col('slot.interview_date'), 'ASC'],
      ['id', 'ASC'],
    ],
    raw: true,
  });

  const [withSlots] = await attachSlots([interview]);
  return { ...withSlots, attempts };
};

exports.createInterview = async (userId, { company_id, country, title, slots }) => {
  if (!company_id || !country || !Array.isArray(slots) || !slots.length) {
    throw new AppError('Company, country and at least one location/date are required', 400);
  }

  const clean = slots.map(s => ({
    location: String(s.location || '').trim(),
    date: String(s.interview_date || '').split('T')[0],
  }));
  if (clean.some(s => !s.location || !isDay(s.date))) {
    throw new AppError('Every row needs a location and a valid date', 400);
  }

  const dates = clean.map(s => s.date);
  if (new Set(dates).size !== dates.length) {
    throw new AppError('Only one interview can happen per day. Use a different date for each location.', 400);
  }

  const locations = [...new Set(clean.map(s => s.location))];
  const opts = await MasterOption.findAll({
    where: {
      is_active: 1,
      [Op.or]: [
        { type: 'COUNTRY', name: country.trim() },
        { type: 'LOCATION', name: { [Op.in]: locations } },
      ],
    },
    attributes: ['type', 'name'],
    raw: true,
  });
  if (!opts.some(o => o.type === 'COUNTRY')) {
    throw new AppError('Invalid country', 400);
  }
  if (opts.filter(o => o.type === 'LOCATION').length !== locations.length) {
    throw new AppError('Select locations from the list', 400);
  }

  const clash = await InterviewSlot.findOne({
    where: { user_id: userId, interview_date: { [Op.in]: dates } },
    attributes: [
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'd'],
      'location',
    ],
    include: [
      {
        model: Interview,
        as: 'interview',
        attributes: [],
        required: true,
        include: [{ model: Company, as: 'company', attributes: ['name'], required: true }],
      },
    ],
  });
  if (clash) {
    throw new AppError(
      `An interview is already scheduled on ${clash.get('d')} (${clash.interview.company.name}, ${clash.location}). Only one interview per day is allowed.`,
      409,
    );
  }

  let interviewId;
  try {
    interviewId = await sequelize.transaction(async transaction => {
      const created = await Interview.create(
        {
          user_id: userId,
          company_id: Number(company_id),
          country: country.trim(),
          interview_date: [...dates].sort()[0],
          title: title ? title.trim() : 'Client Interview Round',
        },
        { transaction },
      );

      await InterviewSlot.destroy({
        where: {
          user_id: userId,
          interview_date: { [Op.in]: dates },
          deleted_at: { [Op.ne]: null },
        },
        force: true,
        paranoid: false,
        transaction,
      });

      await InterviewSlot.bulkCreate(
        clean.map(s => ({
          interview_id: created.id,
          user_id: userId,
          location: s.location,
          interview_date: s.date,
        })),
        { transaction },
      );

      const today = new Date().toISOString().slice(0, 10);
      const todaySlot = await InterviewSlot.findOne({
        where: { interview_id: created.id, interview_date: today },
        transaction,
      });

      if (todaySlot) {
        const cands = await Candidate.findAll({
          where: {
            user_id: userId,
            target_country: country.trim(),
            [Op.and]: [Sequelize.where(Sequelize.fn('DATE', Sequelize.col('created_at')), today)],
          },
          attributes: ['id'],
          transaction,
          raw: true,
        });
        await assignCandidates(
          transaction,
          userId,
          created.id,
          todaySlot.id,
          cands.map(c => c.id),
        );
      }

      return created.id;
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
      throw new AppError('An interview already exists on one of these dates.', 409);
    }
    throw error;
  }

  const created = await Interview.findOne({
    where: { id: interviewId },
    attributes: {
      include: [
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'total_candidates'],
        [Sequelize.literal('0'), 'selected_count'],
      ],
    },
    include: [
      { model: Company, as: 'company', attributes: [], required: true },
      { model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false },
    ],
    group: ['Interview.id'],
    raw: true,
  });

  const [data] = await attachSlots([{
    ...created,
    total_candidates: Number(created.total_candidates) || 0,
    selected_count: 0,
  }]);
  return data;
};

exports.assignCandidatesToInterview = async (interviewId, userId, { candidate_ids = [], slot_id }) => {
  const interview = await Interview.findOne({
    where: { id: interviewId, user_id: userId },
    attributes: ['id'],
  });
  if (!interview) {
    throw new AppError('Interview not found', 404);
  }

  const slots = await InterviewSlot.findAll({
    where: { interview_id: interviewId },
    attributes: ['id'],
    raw: true,
  });
  const slotId = slot_id ? Number(slot_id) : (slots.length === 1 ? slots[0].id : null);
  if (slotId && !slots.some(s => s.id === slotId)) {
    throw new AppError('Slot does not belong to this interview', 400);
  }

  return sequelize.transaction(transaction => (
    assignCandidates(transaction, userId, Number(interviewId), slotId, candidate_ids)
  ));
};

exports.updateInterviewAttempt = async (attemptId, userId, { status, remarks, offer_accepted }) => {
  const attempt = await CandidateInterviewAttempt.findOne({
    where: { id: attemptId },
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
  if (!attempt) {
    throw new AppError('Interview attempt record not found', 404);
  }

  const nextStatus = status || attempt.status;
  let offer = offer_accepted !== undefined ? (toBool(offer_accepted) ? 1 : 0) : attempt.offer_accepted;
  if (nextStatus !== 'SELECTED') offer = 0;

  if (attempt.offer_accepted && !offer && nextStatus === 'SELECTED' && !String(remarks || '').trim()) {
    throw new AppError('Remarks are required when the offer is marked as not accepted', 400);
  }

  await attempt.update({
    status: nextStatus,
    remarks: remarks !== undefined ? remarks : attempt.remarks,
    offer_accepted: offer,
  });

  if (nextStatus === 'SELECTED') {
    await Candidate.update(
      { current_status: 'SELECTED' },
      { where: { id: attempt.candidate_id, user_id: userId, current_status: { [Op.ne]: 'DEPLOYED' } } },
    );
  } else if (nextStatus === 'REJECTED') {
    await Candidate.update(
      { current_status: 'REJECTED' },
      {
        where: {
          id: attempt.candidate_id,
          user_id: userId,
          current_status: { [Op.notIn]: ['SELECTED', 'DEPLOYED'] },
        },
      },
    );
  }

  const updated = await CandidateInterviewAttempt.findOne({
    where: { id: attemptId },
    attributes: {
      include: [
        [Sequelize.col('interview.title'), 'interview_title'],
        [Sequelize.col('interview.country'), 'country'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [Sequelize.col('slot.location'), 'slot_location'],
        [
          Sequelize.fn(
            'DATE_FORMAT',
            Sequelize.fn('COALESCE', Sequelize.col('slot.interview_date'), Sequelize.col('interview.interview_date')),
            '%Y-%m-%d',
          ),
          'interview_date',
        ],
      ],
    },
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
    raw: true,
  });

  return updated;
};

exports.getCandidateInterviewHistory = async (candidateId, userId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);

  const where = { candidate_id: candidateId };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { status: { [Op.like]: like } },
      { remarks: { [Op.like]: like } },
      { '$interview.title$': { [Op.like]: like } },
      { '$interview.country$': { [Op.like]: like } },
      { '$interview.company.name$': { [Op.like]: like } },
      { '$interview.company.code$': { [Op.like]: like } },
      { '$slot.location$': { [Op.like]: like } },
    ];
  }

  const { count: total, rows } = await CandidateInterviewAttempt.findAndCountAll({
    where,
    attributes: {
      include: [
        [Sequelize.col('interview.title'), 'interview_title'],
        [Sequelize.col('interview.country'), 'country'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [Sequelize.col('interview.company.code'), 'company_code'],
        [Sequelize.col('slot.location'), 'slot_location'],
        [
          Sequelize.fn(
            'DATE_FORMAT',
            Sequelize.fn('COALESCE', Sequelize.col('slot.interview_date'), Sequelize.col('interview.interview_date')),
            '%Y-%m-%d',
          ),
          'interview_date',
        ],
      ],
    },
    include: [
      {
        model: Interview,
        as: 'interview',
        where: { user_id: userId },
        attributes: [],
        required: true,
        include: [{ model: Company, as: 'company', attributes: [], required: true }],
      },
      { model: InterviewSlot, as: 'slot', attributes: [], required: false },
    ],
    subQuery: false,
    distinct: true,
    order: [
      [Sequelize.col('interview.interview_date'), 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
    raw: true,
  });

  return {
    data: rows,
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.deleteInterview = async (id, userId) => {
  await sequelize.transaction(async transaction => {
    const interview = await Interview.findOne({ where: { id, user_id: userId }, transaction });
    if (!interview) {
      throw new AppError('Interview not found', 404);
    }
    await CandidateInterviewAttempt.destroy({ where: { interview_id: id }, transaction });
    await InterviewSlot.destroy({ where: { interview_id: id }, transaction });
    await interview.destroy({ transaction });
  });
  return Number(id);
};
