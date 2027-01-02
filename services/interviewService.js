const AppError = require('../errors/AppError');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { toBool, nz } = require('../utils/sanitize');
const { exactMatchCandidates, exactMatchSqlList } = require('../utils/encryption');
const notificationService = require('./notificationService');
const {
  Interview,
  InterviewSlot,
  CandidateInterviewAttempt,
  CandidateHiring,
  Candidate,
  CandidateDocument,
  Agent,
  Company,
  MasterOption,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

const parseCandidateIds = (...values) => {
  const ids = [];
  for (const val of values) {
    if (val === undefined || val === null || val === '') continue;
    const arr = Array.isArray(val) ? val : [val];
    for (const item of arr) {
      if (item === undefined || item === null || item === '') continue;
      const n = Number(item);
      if (Number.isInteger(n) && n > 0 && !ids.includes(n)) {
        ids.push(n);
      }
    }
  }
  return ids;
};

const attachCandidates = async rows => {
  if (!rows.length) return rows;
  const attempts = await CandidateInterviewAttempt.findAll({
    where: { interview_id: { [Op.in]: rows.map(r => r.id) } },
    attributes: [
      'interview_id',
      'slot_id',
      'candidate_id',
      'status',
      [Sequelize.col('candidate.full_name'), 'full_name'],
      [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
    ],
    include: [{ model: Candidate, as: 'candidate', attributes: [], required: true }],
    order: [['id', 'ASC']],
    raw: true,
  });

  const byInterview = {};
  attempts.forEach(a => {
    (byInterview[a.interview_id] = byInterview[a.interview_id] || []).push({
      id: a.candidate_id,
      full_name: a.full_name,
      candidate_code: a.candidate_code,
      status: a.status,
      slot_id: a.slot_id,
    });
  });

  return rows.map(r => {
    const candidates = byInterview[r.id] || [];
    const candidate_names = candidates.map(c => c.full_name);
    return {
      ...r,
      candidate_name: candidate_names.length ? candidate_names.join(', ') : null,
      candidate_names,
      candidates,
    };
  });
};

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

    let attempt = await CandidateInterviewAttempt.findOne({
      where: { candidate_id: candidateId, interview_id: interviewId },
      transaction,
    });

    if (!attempt) {
      const maxAttempt = await CandidateInterviewAttempt.max('attempt_number', {
        where: { candidate_id: candidateId },
        paranoid: false,
        transaction,
      });
      attempt = await CandidateInterviewAttempt.create(
        {
          interview_id: interviewId,
          candidate_id: candidateId,
          slot_id: slotId || null,
          attempt_number: (Number(maxAttempt) || 0) + 1,
          status: 'PENDING',
        },
        { transaction },
      );
      assigned++;
      if (candidate.current_status === 'NEW') {
        await candidate.update({ current_status: 'INTERVIEWING' }, { transaction });
      }
    } else if (Number(attempt.slot_id || 0) !== Number(slotId || 0)) {
      await attempt.update(
        { slot_id: slotId || null },
        { transaction },
      );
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

exports.listInterviews = async (userId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const companyIdRaw = nz(query.company_id);
  const country = nz(query.country);
  const location = nz(query.location);

  const where = {};
  if (companyIdRaw && companyIdRaw.toUpperCase() !== 'ALL') {
    const companyId = Number(companyIdRaw);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      throw new AppError('Valid company_id is required', 400);
    }
    where.company_id = companyId;
  }
  if (country && country.toUpperCase() !== 'ALL') {
    where.country = country;
  }
  if (location && location.toUpperCase() !== 'ALL') {
    const escLocation = sequelize.escape(location);
    where[Op.and] = [
      sequelize.literal(
        `EXISTS (SELECT 1 FROM interview_slots s WHERE s.interview_id = Interview.id AND s.deleted_at IS NULL AND s.location = ${escLocation})`,
      ),
    ];
  }
  if (search) {
    const allRows = await Interview.findAll({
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
      raw: true,
    });
    const formattedAll = allRows.map(r => ({
      ...r,
      total_candidates: Number(r.total_candidates) || 0,
      selected_count: Number(r.selected_count) || 0,
    }));
    const withSlotsAll = await attachSlots(formattedAll);
    const enrichedAll = await attachCandidates(withSlotsAll);
    const matched = filterBySearch(enrichedAll, search, [
      'title',
      'country',
      'company_name',
      'company_code',
      item => (item.slots || []).map(s => s.location || '').join(' '),
      item => (item.candidates || []).map(c => `${c.full_name || ''} ${c.candidate_code || ''} ${c.phone || ''}`).join(' '),
    ]);
    const pageData = matched.slice(offset, offset + limit);
    return {
      data: pageData,
      kpis: {
        total: matched.length,
        assigned: matched.reduce((sum, iv) => sum + (Number(iv.total_candidates) || 0), 0),
        selected: matched.reduce((sum, iv) => sum + (Number(iv.selected_count) || 0), 0),
      },
      pagination: buildPaginationMeta(page, limit, matched.length, pageData.length),
    };
  }

  const [total, kpiRow, rows] = await Promise.all([
    Interview.count({
      where,
      include: [{ model: Company, as: 'company', attributes: [], required: true }],
    }),
    Interview.findOne({
      where,
      attributes: [
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'assigned'],
        [
          Sequelize.literal("COALESCE(SUM(attempts.status = 'SELECTED'), 0)"),
          'selected',
        ],
      ],
      include: [
        { model: Company, as: 'company', attributes: [], required: true },
        { model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false },
      ],
      subQuery: false,
      raw: true,
    }),
    Interview.findAll({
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
    }),
  ]);

  const formatted = rows.map(r => ({
    ...r,
    total_candidates: Number(r.total_candidates) || 0,
    selected_count: Number(r.selected_count) || 0,
  }));

  const withSlots = await attachSlots(formatted);
  return {
    data: await attachCandidates(withSlots),
    kpis: {
      total,
      assigned: Number(kpiRow?.assigned) || 0,
      selected: Number(kpiRow?.selected) || 0,
    },
    pagination: buildPaginationMeta(page, limit, total, formatted.length),
  };
};

exports.getInterviewById = async (id, _userId) => {
  const interview = await Interview.findOne({
    where: { id },
    attributes: {
      include: [
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
      ],
    },
    include: [{ model: Company, as: 'company', attributes: [], required: true, paranoid: false }],
    paranoid: false,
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
      { model: InterviewSlot, as: 'slot', attributes: [], required: false, paranoid: false },
    ],
    paranoid: !interview.deleted_at,
    order: [
      [Sequelize.col('slot.interview_date'), 'ASC'],
      ['id', 'ASC'],
    ],
    raw: true,
  });

  const formattedAttempts = attempts.map(a => ({
    ...a,
    offer_accepted: Boolean(a.offer_accepted),
  }));

  const attemptsBySlot = {};
  formattedAttempts.forEach(a => {
    if (a.slot_id) {
      (attemptsBySlot[a.slot_id] = attemptsBySlot[a.slot_id] || []).push(a);
    }
  });

  const [withSlots] = await attachSlots([interview], {
    includeDeletedForDeletedInterviews: Boolean(interview.deleted_at),
  });
  const slotsWithAttempts = (withSlots.slots || []).map(slot => ({
    ...slot,
    attempts: attemptsBySlot[slot.id] || [],
  }));

  return {
    ...withSlots,
    is_deleted: Boolean(interview.deleted_at),
    slots: slotsWithAttempts,
    attempts: formattedAttempts,
  };
};

const normalizeSlots = slots => slots.map(s => ({
  id: s.id ? Number(s.id) : null,
  location: String(s.location || '').trim(),
  date: String(s.interview_date || '').split('T')[0],
  candidateIds: parseCandidateIds(s.candidate_id, s.candidate_ids),
}));

const validateMasterOptions = async ({ country, locations = [] }) => {
  const orConditions = [];
  if (country) orConditions.push({ type: 'COUNTRY', name: country.trim() });
  if (locations.length) orConditions.push({ type: 'LOCATION', name: { [Op.in]: locations } });
  if (!orConditions.length) return;

  const opts = await MasterOption.findAll({
    where: { is_active: 1, [Op.or]: orConditions },
    attributes: ['type', 'name'],
    raw: true,
  });
  if (country && !opts.some(o => o.type === 'COUNTRY')) {
    throw new AppError('Invalid country', 400);
  }
  if (locations.length && opts.filter(o => o.type === 'LOCATION').length !== locations.length) {
    throw new AppError('Select locations from the list', 400);
  }
};

const checkDateClash = async (userId, dates, excludeInterviewId = null) => {
  if (!dates.length) return;
  const where = { user_id: userId, interview_date: { [Op.in]: dates } };
  if (excludeInterviewId) {
    where.interview_id = { [Op.ne]: Number(excludeInterviewId) };
  }
  const clash = await InterviewSlot.findOne({
    where,
    attributes: [
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'd'],
      'location',
      [Sequelize.col('interview.company.name'), 'company_name'],
    ],
    include: [
      {
        model: Interview,
        as: 'interview',
        attributes: [],
        required: true,
        include: [{ model: Company, as: 'company', attributes: [], required: true }],
      },
    ],
    raw: true,
  });
  if (clash) {
    throw new AppError(
      `An interview is already scheduled on ${clash.d} (${clash.company_name || 'Another company'}, ${clash.location}). Only one interview per day is allowed.`,
      409,
    );
  }
};

const assertAssignableCandidates = async (transaction, userId, candidateIds) => {
  if (!candidateIds.length) return;
  const ownedCands = await Candidate.findAll({
    where: { id: { [Op.in]: candidateIds }, user_id: userId },
    attributes: ['id'],
    transaction,
    raw: true,
  });
  if (ownedCands.length !== candidateIds.length) {
    throw new AppError('Selected candidate not found', 404);
  }
};

const fetchEnrichedInterview = async id => {
  const row = await Interview.findOne({
    where: { id },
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
    raw: true,
  });

  const withSlots = await attachSlots([{
    ...row,
    total_candidates: Number(row.total_candidates) || 0,
    selected_count: Number(row.selected_count) || 0,
  }]);
  const [data] = await attachCandidates(withSlots);
  return data;
};

exports.createInterview = async (userId, { company_id, country, title, slots, candidate_id, candidate_ids }) => {
  if (!company_id || !country || !Array.isArray(slots) || !slots.length) {
    throw new AppError('Company, country and at least one location/date are required', 400);
  }

  const clean = normalizeSlots(slots);
  const topCandidateIds = parseCandidateIds(candidate_id, candidate_ids);
  const allExplicitIds = parseCandidateIds(
    topCandidateIds,
    ...clean.map(s => s.candidateIds),
  );
  if (clean.some(s => !s.location || !isDay(s.date))) {
    throw new AppError('Every row needs a location and a valid date', 400);
  }

  const dates = clean.map(s => s.date);
  if (new Set(dates).size !== dates.length) {
    throw new AppError('Only one interview can happen per day. Use a different date for each location.', 400);
  }

  const locations = [...new Set(clean.map(s => s.location))];
  await validateMasterOptions({ country, locations });
  await checkDateClash(userId, dates);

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

      const createdSlots = await InterviewSlot.findAll({
        where: { interview_id: created.id },
        attributes: ['id', 'interview_date'],
        order: [['id', 'ASC']],
        transaction,
        raw: true,
      });

      if (allExplicitIds.length) {
        await assertAssignableCandidates(transaction, userId, allExplicitIds);

        for (let i = 0; i < clean.length; i++) {
          if (clean[i].candidateIds.length && createdSlots[i]) {
            await assignCandidates(transaction, userId, created.id, createdSlots[i].id, clean[i].candidateIds);
          }
        }
        if (topCandidateIds.length) {
          const defaultSlotId = createdSlots.length === 1 ? createdSlots[0].id : null;
          await assignCandidates(transaction, userId, created.id, defaultSlotId, topCandidateIds);
        }
      }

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

  const createdInterview = await fetchEnrichedInterview(interviewId);
  notificationService.pushRealtimeNotification({
    userIds: [userId],
    id: `drive-${createdInterview.id}`,
    type: 'UPCOMING_INTERVIEW',
    severity: 'info',
    icon: 'calendar',
    title: `${createdInterview.company_name}: ${createdInterview.title}`,
    subtitle: `${createdInterview.country} • interview scheduled`,
    tag: 'Scheduled',
    entity: { type: 'interview', id: createdInterview.id },
  });
  return createdInterview;
};

exports.updateInterview = async (id, userId, body = {}) => {
  const interview = await Interview.findOne({ where: { id, user_id: userId } });
  if (!interview) {
    throw new AppError('Interview drive not found', 404);
  }

  const { company_id, country, title, slots, candidate_id, candidate_ids } = body;

  if (company_id !== undefined) {
    const company = await Company.findOne({
      where: { id: Number(company_id), is_active: 1 },
      attributes: ['id'],
    });
    if (!company) {
      throw new AppError('Company not found', 404);
    }
  }

  let cleanSlots = null;
  let dates = [];
  if (slots !== undefined) {
    if (!Array.isArray(slots) || !slots.length) {
      throw new AppError('At least one location/date slot is required', 400);
    }
    cleanSlots = normalizeSlots(slots);
    if (cleanSlots.some(s => !s.location || !isDay(s.date))) {
      throw new AppError('Every row needs a location and a valid date', 400);
    }
    dates = cleanSlots.map(s => s.date);
    if (new Set(dates).size !== dates.length) {
      throw new AppError('Only one interview can happen per day. Use a different date for each location.', 400);
    }
  }

  const locations = cleanSlots ? [...new Set(cleanSlots.map(s => s.location))] : [];
  await validateMasterOptions({
    country: country !== undefined ? country : null,
    locations,
  });
  if (dates.length) {
    await checkDateClash(userId, dates, id);
  }

  const hasTopCandidates = candidate_id !== undefined || candidate_ids !== undefined;
  const topCandidateIds = parseCandidateIds(candidate_id, candidate_ids);
  const slotCandidateIds = cleanSlots ? parseCandidateIds(...cleanSlots.map(s => s.candidateIds)) : [];
  const allExplicitIds = parseCandidateIds(topCandidateIds, slotCandidateIds);

  try {
    await sequelize.transaction(async transaction => {
      const updates = {};
      if (company_id !== undefined) updates.company_id = Number(company_id);
      if (country !== undefined) updates.country = country.trim();
      if (title !== undefined) updates.title = title ? String(title).trim() : 'Client Interview Round';
      if (dates.length) updates.interview_date = [...dates].sort()[0];
      if (Object.keys(updates).length) {
        await interview.update(updates, { transaction });
      }

      let activeSlots = await InterviewSlot.findAll({
        where: { interview_id: id },
        order: [['id', 'ASC']],
        transaction,
      });

      if (cleanSlots) {
        const existingById = new Map(activeSlots.map(s => [s.id, s]));
        const existingByDate = new Map(activeSlots.map(s => [String(s.interview_date), s]));
        const matchedIds = new Set();
        const plan = cleanSlots.map(s => {
          let match = (s.id && existingById.get(s.id)) || existingByDate.get(s.date) || null;
          if (match && matchedIds.has(match.id)) match = null;
          if (match) matchedIds.add(match.id);
          return { input: s, match };
        });

        const toRemoveIds = activeSlots.filter(s => !matchedIds.has(s.id)).map(s => s.id);
        if (toRemoveIds.length) {
          await CandidateInterviewAttempt.update(
            { slot_id: null },
            { where: { interview_id: id, slot_id: { [Op.in]: toRemoveIds } }, transaction },
          );
          await InterviewSlot.destroy({
            where: { id: { [Op.in]: toRemoveIds } },
            force: true,
            transaction,
          });
        }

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

        // Temporarily free dates on matched slots that are swapping dates within this same interview
        const matchedModels = plan.filter(p => p.match).map(p => p.match);
        for (let i = 0; i < matchedModels.length; i++) {
          const tmpMonth = String(Math.floor(i / 28) + 1).padStart(2, '0');
          const tmpDay = String((i % 28) + 1).padStart(2, '0');
          await matchedModels[i].update({ interview_date: `1900-${tmpMonth}-${tmpDay}` }, { transaction });
        }

        const resolvedSlots = [];
        for (const item of plan) {
          if (item.match) {
            await item.match.update(
              { location: item.input.location, interview_date: item.input.date },
              { transaction },
            );
            resolvedSlots.push(item.match);
          } else {
            const createdSlot = await InterviewSlot.create(
              {
                interview_id: Number(id),
                user_id: userId,
                location: item.input.location,
                interview_date: item.input.date,
              },
              { transaction },
            );
            resolvedSlots.push(createdSlot);
          }
        }
        activeSlots = resolvedSlots;
      }

      if (hasTopCandidates || slotCandidateIds.length) {
        await assertAssignableCandidates(transaction, userId, allExplicitIds, id);

        if (hasTopCandidates) {
          const currentAttempts = await CandidateInterviewAttempt.findAll({
            where: { interview_id: id },
            attributes: ['id', 'candidate_id'],
            transaction,
            raw: true,
          });
          const keepSet = new Set(allExplicitIds);
          const removedCandidateIds = currentAttempts
            .filter(a => !keepSet.has(a.candidate_id))
            .map(a => a.candidate_id);

          if (removedCandidateIds.length) {
            await CandidateInterviewAttempt.destroy({
              where: { interview_id: id, candidate_id: { [Op.in]: removedCandidateIds } },
              force: true,
              transaction,
            });
            await Candidate.update(
              { current_status: 'NEW' },
              {
                where: {
                  id: { [Op.in]: removedCandidateIds },
                  user_id: userId,
                  current_status: 'INTERVIEWING',
                },
                transaction,
              },
            );
          }
        }

        if (cleanSlots) {
          for (let i = 0; i < cleanSlots.length; i++) {
            if (cleanSlots[i].candidateIds.length && activeSlots[i]) {
              const sIds = cleanSlots[i].candidateIds;
              await CandidateInterviewAttempt.update(
                { slot_id: activeSlots[i].id },
                { where: { interview_id: id, candidate_id: { [Op.in]: sIds } }, transaction },
              );
              await assignCandidates(transaction, userId, Number(id), activeSlots[i].id, sIds);
            }
          }
        }
        if (topCandidateIds.length) {
          const defaultSlotId = activeSlots.length === 1 ? activeSlots[0].id : null;
          if (defaultSlotId) {
            await CandidateInterviewAttempt.update(
              { slot_id: defaultSlotId },
              { where: { interview_id: id, candidate_id: { [Op.in]: topCandidateIds }, slot_id: null }, transaction },
            );
          }
          await assignCandidates(transaction, userId, Number(id), defaultSlotId, topCandidateIds);
        }
      }
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
      throw new AppError('An interview already exists on one of these dates.', 409);
    }
    throw error;
  }

  return fetchEnrichedInterview(id);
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

const applyAttemptUpdate = async (attempt, userId, { status, remarks, offer_accepted }, transaction) => {
  const nextStatus = status ? String(status).trim().toUpperCase() : attempt.status;
  let offer = offer_accepted !== undefined ? (toBool(offer_accepted) ? 1 : 0) : attempt.offer_accepted;
  if (nextStatus !== 'SELECTED') offer = 0;

  if (attempt.offer_accepted && !offer && nextStatus === 'SELECTED' && !String(remarks || '').trim()) {
    throw new AppError('Remarks are required when the offer is marked as not accepted', 400);
  }

  await attempt.update(
    {
      status: nextStatus,
      remarks: remarks !== undefined ? remarks : attempt.remarks,
      offer_accepted: offer,
    },
    { transaction },
  );

  const candidateStatusMap = {
    SELECTED: 'SELECTED',
    REJECTED: 'REJECTED',
    PENDING: 'INTERVIEWING',
    ABSENT: 'INTERVIEWING',
  };
  const nextCandidateStatus = candidateStatusMap[nextStatus];
  if (nextCandidateStatus) {
    await Candidate.update(
      { current_status: nextCandidateStatus },
      {
        where: {
          id: attempt.candidate_id,
          current_status: { [Op.ne]: 'DEPLOYED' },
        },
        transaction,
      },
    );
  }
};

const fetchEnrichedAttempts = async attemptIds => {
  if (!attemptIds.length) return [];
  return CandidateInterviewAttempt.findAll({
    where: { id: { [Op.in]: attemptIds } },
    attributes: {
      include: [
        [Sequelize.col('interview.title'), 'interview_title'],
        [Sequelize.col('interview.country'), 'country'],
        [Sequelize.col('interview.company.name'), 'company_name'],
        [Sequelize.col('slot.location'), 'slot_location'],
        [Sequelize.col('candidate.current_status'), 'candidate_current_status'],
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
      { model: Candidate, as: 'candidate', attributes: [], required: false },
    ],
    order: [['id', 'ASC']],
    raw: true,
  });
};

exports.updateInterviewAttempt = async (attemptId, userId, body) => {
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

  await sequelize.transaction(transaction => applyAttemptUpdate(attempt, userId, body, transaction));

  const [updated] = await fetchEnrichedAttempts([attemptId]);
  const cand = await Candidate.findByPk(attempt.candidate_id, {
    attributes: ['id', 'full_name', 'agent_id'],
    include: [{ model: Agent, as: 'agent', attributes: ['user_id'], required: false }],
    raw: true,
  });
  const notifyIds = [userId, cand?.['agent.user_id']].filter(Boolean);
  notificationService.pushRealtimeNotification({
    userIds: notifyIds,
    type: 'INTERVIEW_RESULT_UPDATED',
    severity: updated?.status === 'REJECTED' ? 'medium' : 'info',
    icon: 'calendar',
    title: `${cand?.full_name || 'Candidate'}: ${updated?.status || 'UPDATED'}`,
    subtitle: `${updated?.company_name || ''} • ${updated?.interview_title || ''}`.trim(),
    tag: updated?.status || null,
    entity: { type: 'candidate', id: attempt.candidate_id },
  });
  return updated;
};

exports.bulkUpdateInterviewAttempts = async (userId, body = {}) => {
  const items = Array.isArray(body) ? body : body.attempts;
  if (!Array.isArray(items) || !items.length) {
    throw new AppError('attempts array is required', 400);
  }

  const normalized = items.map(item => ({
    id: Number(item.id ?? item.attempt_id),
    status: item.status !== undefined && item.status !== null && String(item.status).trim() !== ''
      ? String(item.status).trim().toUpperCase()
      : undefined,
    remarks: item.remarks,
    offer_accepted: item.offer_accepted,
  }));
  const attemptIds = [...new Set(normalized.map(i => i.id))];

  const found = await CandidateInterviewAttempt.findAll({
    where: { id: { [Op.in]: attemptIds } },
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

  const byId = new Map(found.map(a => [a.id, a]));
  const missing = attemptIds.filter(id => !byId.has(id));
  if (missing.length) {
    throw new AppError(`Interview attempt record not found: ${missing.join(', ')}`, 404);
  }

  await sequelize.transaction(async transaction => {
    for (const item of normalized) {
      await applyAttemptUpdate(byId.get(item.id), userId, item, transaction);
    }
  });

  const updatedList = await fetchEnrichedAttempts(attemptIds);
  notificationService.pushRealtimeNotification({
    userIds: [userId],
    type: 'INTERVIEW_RESULTS_BULK_UPDATED',
    severity: 'info',
    icon: 'calendar',
    title: `Updated ${updatedList.length} interview result(s)`,
    subtitle: 'Interview statuses have been updated',
    tag: 'Updated',
  });
  return updatedList;
};

const formatAttemptHistoryRows = async rows => {
  if (!rows.length) return [];
  const attemptIds = rows.map(r => r.id);
  const hirings = await CandidateHiring.findAll({
    where: { interview_attempt_id: { [Op.in]: attemptIds } },
    paranoid: false,
    order: [['hiring_date', 'DESC'], ['id', 'DESC']],
    raw: true,
  });

  const hiringByAttempt = new Map();
  hirings.forEach(h => {
    if (!hiringByAttempt.has(h.interview_attempt_id)) {
      hiringByAttempt.set(h.interview_attempt_id, h);
    }
  });

  return rows.map(r => ({
    ...r,
    is_deleted: Boolean(r.deleted_at || r.interview_deleted_at),
    hiring: hiringByAttempt.get(r.id) || null,
  }));
};

exports.getCandidateInterviewHistory = async (candidateId, userId, query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);

  const historyInclude = [
    {
      model: Interview,
      as: 'interview',
      attributes: [],
      required: true,
      paranoid: false,
      include: [{ model: Company, as: 'company', attributes: [], required: true, paranoid: false }],
    },
    { model: InterviewSlot, as: 'slot', attributes: [], required: false, paranoid: false },
  ];
  const historyAttributes = {
    include: [
      [Sequelize.col('interview.title'), 'interview_title'],
      [Sequelize.col('interview.country'), 'country'],
      [Sequelize.col('interview.deleted_at'), 'interview_deleted_at'],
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
  };
  const historyOrder = [
    [Sequelize.col('interview.interview_date'), 'DESC'],
    ['id', 'DESC'],
  ];

  const where = { candidate_id: candidateId };
  if (search) {
    const allRows = await CandidateInterviewAttempt.findAll({
      where,
      attributes: historyAttributes,
      include: historyInclude,
      paranoid: false,
      subQuery: false,
      order: historyOrder,
      raw: true,
    });
    const matched = filterBySearch(allRows, search, [
      'status', 'remarks', 'interview_title', 'country', 'company_name', 'company_code', 'slot_location',
    ]);
    const pageRows = matched.slice(offset, offset + limit);
    return {
      data: await formatAttemptHistoryRows(pageRows),
      pagination: buildPaginationMeta(page, limit, matched.length, pageRows.length),
    };
  }

  const { count: total, rows } = await CandidateInterviewAttempt.findAndCountAll({
    where,
    attributes: historyAttributes,
    include: historyInclude,
    paranoid: false,
    subQuery: false,
    distinct: true,
    order: historyOrder,
    limit,
    offset,
    raw: true,
  });

  return {
    data: await formatAttemptHistoryRows(rows),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.listInterviewOptions = async (query = {}) => {
  const companyIdRaw = nz(query.company_id);
  const country = nz(query.country);
  const search = nz(query.search);

  const where = {};
  if (companyIdRaw && companyIdRaw.toUpperCase() !== 'ALL') {
    const companyId = Number(companyIdRaw);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      throw new AppError('Valid company_id is required', 400);
    }
    where.company_id = companyId;
  }
  if (country && country.toUpperCase() !== 'ALL') {
    where.country = country;
  }
  const rows = await Interview.findAll({
    where,
    attributes: [
      'id',
      [Sequelize.col('company.name'), 'company_name'],
      'title',
      'country',
    ],
    include: [{ model: Company, as: 'company', attributes: [], required: true }],
    order: [
      ['interview_date', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });

  if (!rows.length) {
    return { data: [] };
  }

  const slots = await InterviewSlot.findAll({
    where: { interview_id: { [Op.in]: rows.map(r => r.id) } },
    attributes: [
      'id',
      'interview_id',
      'location',
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
    ],
    order: [
      ['interview_date', 'ASC'],
      ['id', 'ASC'],
    ],
    raw: true,
  });

  const slotsByInterview = {};
  slots.forEach(({ id, interview_id, location, interview_date }) => {
    (slotsByInterview[interview_id] = slotsByInterview[interview_id] || []).push({
      id,
      location,
      interview_date,
    });
  });

  const combined = rows.map(row => ({
    ...row,
    slots: slotsByInterview[row.id] || [],
  }));

  const data = search
    ? filterBySearch(combined, search, [
        'title',
        'country',
        'company_name',
        item => (item.slots || []).map(s => s.location || '').join(' '),
      ])
    : combined;

  return { data };
};

exports.getInterviewSlotCandidates = async (params = {}) => {
  const interviewId = Number(params.interview_id);
  if (!Number.isInteger(interviewId) || interviewId <= 0) {
    throw new AppError('Valid interview_id is required', 400);
  }

  const rawSlotId = nz(params.slot_id);
  let slotId = null;
  if (rawSlotId && rawSlotId.toUpperCase() !== 'ALL') {
    slotId = Number(rawSlotId);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      throw new AppError('Valid slot_id is required', 400);
    }
  }

  const interview = await Interview.findOne({
    where: { id: interviewId },
    attributes: [
      'id',
      'company_id',
      'title',
      'country',
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
      [Sequelize.col('company.name'), 'company_name'],
      [Sequelize.col('company.code'), 'company_code'],
    ],
    include: [{ model: Company, as: 'company', attributes: [], required: true }],
    raw: true,
  });
  if (!interview) {
    throw new AppError('Interview drive not found', 404);
  }

  let slot = null;
  if (slotId !== null) {
    slot = await InterviewSlot.findOne({
      where: { id: slotId, interview_id: interviewId },
      attributes: [
        'id',
        'interview_id',
        'location',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
      ],
      raw: true,
    });
    if (!slot) {
      throw new AppError('Interview slot not found', 404);
    }
  }

  const { page, limit, offset, search } = parsePagination(params, 50);
  const status = nz(params.status);

  const baseWhere = {
    interview_id: interviewId,
    ...(slotId !== null ? { slot_id: slotId } : {}),
  };
  const hasStatusFilter = status && status.toUpperCase() !== 'ALL';
  const where = { ...baseWhere };
  if (hasStatusFilter) {
    where.status = status.toUpperCase();
  }

  if (search) {
    const allRows = await CandidateInterviewAttempt.findAll({
      where: baseWhere,
      attributes: [
        ['id', 'attempt_id'],
        'interview_id',
        'slot_id',
        'attempt_number',
        'status',
        'offer_accepted',
        'remarks',
        [Sequelize.col('slot.location'), 'slot_location'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('slot.interview_date'), '%Y-%m-%d'), 'slot_date'],
        [Sequelize.col('candidate.id'), 'id'],
        [Sequelize.col('candidate.id'), 'candidate_id'],
        [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
        [Sequelize.col('candidate.full_name'), 'full_name'],
        [Sequelize.col('candidate.phone'), 'phone'],
        [Sequelize.col('candidate.email'), 'email'],
        [Sequelize.col('candidate.gender'), 'gender'],
        [Sequelize.col('candidate.date_of_birth'), 'date_of_birth'],
        [Sequelize.col('candidate.target_country'), 'target_country'],
        [Sequelize.col('candidate.profession_applied'), 'profession_applied'],
        [Sequelize.col('candidate.source_type'), 'source_type'],
        [Sequelize.col('candidate.agent_id'), 'agent_id'],
        [Sequelize.col('candidate.agent.name'), 'agent_name'],
        [Sequelize.col('candidate.agent.channel_type'), 'agent_channel'],
        [Sequelize.col('candidate.documents.passport_number'), 'passport_number'],
        [Sequelize.col('candidate.candidate_photo_url'), 'candidate_photo_url'],
        [Sequelize.col('candidate.consent_video_url'), 'consent_video_url'],
        [Sequelize.col('candidate.cv_url'), 'cv_url'],
        [Sequelize.col('candidate.current_status'), 'current_status'],
      ],
      include: [
        {
          model: Candidate,
          as: 'candidate',
          attributes: [],
          required: true,
          include: [
            { model: Agent, as: 'agent', attributes: [], required: false },
            { model: CandidateDocument, as: 'documents', attributes: [], required: false },
          ],
        },
        { model: InterviewSlot, as: 'slot', attributes: [], required: false },
      ],
      subQuery: false,
      order: [['id', 'ASC']],
      raw: true,
    });
    const searchMatched = filterBySearch(allRows, search, [
      'full_name', 'phone', 'candidate_code', 'email', 'profession_applied',
      'target_country', 'agent_name', 'passport_number', 'slot_location', 'remarks',
    ]);
    const kpis = { total: 0, pending: 0, selected: 0, rejected: 0, absent: 0 };
    searchMatched.forEach(r => {
      kpis.total += 1;
      const key = String(r.status || '').toLowerCase();
      if (Object.prototype.hasOwnProperty.call(kpis, key)) {
        kpis[key] += 1;
      }
    });
    const statusMatched = hasStatusFilter
      ? searchMatched.filter(r => String(r.status || '').toUpperCase() === status.toUpperCase())
      : searchMatched;
    const pageRows = statusMatched.slice(offset, offset + limit);
    return {
      interview,
      slot,
      data: pageRows.map(r => ({ ...r, offer_accepted: Boolean(r.offer_accepted) })),
      kpis,
      pagination: buildPaginationMeta(page, limit, statusMatched.length, pageRows.length),
    };
  }

  const [{ count: total, rows }, kpiRows] = await Promise.all([
    CandidateInterviewAttempt.findAndCountAll({
      where,
      attributes: [
        ['id', 'attempt_id'],
        'interview_id',
        'slot_id',
        'attempt_number',
        'status',
        'offer_accepted',
        'remarks',
        [Sequelize.col('slot.location'), 'slot_location'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('slot.interview_date'), '%Y-%m-%d'), 'slot_date'],
        [Sequelize.col('candidate.id'), 'id'],
        [Sequelize.col('candidate.id'), 'candidate_id'],
        [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
        [Sequelize.col('candidate.full_name'), 'full_name'],
        [Sequelize.col('candidate.phone'), 'phone'],
        [Sequelize.col('candidate.email'), 'email'],
        [Sequelize.col('candidate.gender'), 'gender'],
        [Sequelize.col('candidate.date_of_birth'), 'date_of_birth'],
        [Sequelize.col('candidate.target_country'), 'target_country'],
        [Sequelize.col('candidate.profession_applied'), 'profession_applied'],
        [Sequelize.col('candidate.source_type'), 'source_type'],
        [Sequelize.col('candidate.agent_id'), 'agent_id'],
        [Sequelize.col('candidate.agent.name'), 'agent_name'],
        [Sequelize.col('candidate.agent.channel_type'), 'agent_channel'],
        [Sequelize.col('candidate.documents.passport_number'), 'passport_number'],
        [Sequelize.col('candidate.candidate_photo_url'), 'candidate_photo_url'],
        [Sequelize.col('candidate.consent_video_url'), 'consent_video_url'],
        [Sequelize.col('candidate.cv_url'), 'cv_url'],
        [Sequelize.col('candidate.current_status'), 'current_status'],
      ],
      include: [
        {
          model: Candidate,
          as: 'candidate',
          attributes: [],
          required: true,
          include: [
            { model: Agent, as: 'agent', attributes: [], required: false },
            { model: CandidateDocument, as: 'documents', attributes: [], required: false },
          ],
        },
        { model: InterviewSlot, as: 'slot', attributes: [], required: false },
      ],
      subQuery: false,
      distinct: true,
      order: [['id', 'ASC']],
      limit,
      offset,
      raw: true,
    }),
    CandidateInterviewAttempt.findAll({
      where: baseWhere,
      attributes: [
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('CandidateInterviewAttempt.id')), 'count'],
      ],
      include: search
        ? [
            {
              model: Candidate,
              as: 'candidate',
              attributes: [],
              required: true,
              include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
            },
          ]
        : [],
      group: ['CandidateInterviewAttempt.status'],
      subQuery: false,
      raw: true,
    }),
  ]);

  const kpis = { total: 0, pending: 0, selected: 0, rejected: 0, absent: 0 };
  kpiRows.forEach(r => {
    const count = Number(r.count) || 0;
    kpis.total += count;
    const key = String(r.status || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(kpis, key)) {
      kpis[key] = count;
    }
  });

  return {
    interview,
    slot,
    data: rows.map(r => ({ ...r, offer_accepted: Boolean(r.offer_accepted) })),
    kpis,
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.updateInterviewSlotCandidate = async (body = {}) => {
  const interviewId = Number(body.interview_id);
  if (!Number.isInteger(interviewId) || interviewId <= 0) {
    throw new AppError('Valid interview_id is required', 400);
  }

  const slotId = Number(body.slot_id);
  if (!Number.isInteger(slotId) || slotId <= 0) {
    throw new AppError('Valid slot_id is required', 400);
  }

  const isMulti = Array.isArray(body.candidate_ids);
  const candidateIds = parseCandidateIds(body.candidate_id, body.candidate_ids);
  if (!candidateIds.length) {
    throw new AppError('Valid candidate_id is required', 400);
  }

  const [interview, slot, candidates] = await Promise.all([
    Interview.findOne({
      where: { id: interviewId },
      attributes: [
        'id',
        'company_id',
        'title',
        'country',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
      ],
      include: [{ model: Company, as: 'company', attributes: [], required: true }],
      raw: true,
    }),
    InterviewSlot.findOne({
      where: { id: slotId, interview_id: interviewId },
      attributes: [
        'id',
        'interview_id',
        'location',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('InterviewSlot.interview_date'), '%Y-%m-%d'), 'interview_date'],
      ],
      raw: true,
    }),
    Candidate.findAll({
      where: { id: { [Op.in]: candidateIds } },
      attributes: ['id', 'current_status'],
    }),
  ]);

  if (!interview) {
    throw new AppError('Interview drive not found', 404);
  }
  if (!slot) {
    throw new AppError('Interview slot not found', 404);
  }
  if (candidates.length !== candidateIds.length) {
    const foundSet = new Set(candidates.map(c => c.id));
    const missing = candidateIds.filter(id => !foundSet.has(id));
    throw new AppError(`Candidate not found: ${missing.join(', ')}`, 404);
  }

  const attemptIds = [];
  await sequelize.transaction(async transaction => {
    for (const candidate of candidates) {
      const existing = await CandidateInterviewAttempt.findOne({
        where: { candidate_id: candidate.id, interview_id: interviewId },
        transaction,
      });

      if (existing) {
        await existing.update(
          {
            slot_id: slotId,
            ...(body.status !== undefined && String(body.status).trim() !== ''
              ? { status: String(body.status).trim().toUpperCase() }
              : {}),
            ...(body.remarks !== undefined ? { remarks: body.remarks } : {}),
          },
          { transaction },
        );
        attemptIds.push(existing.id);
      } else {
        const maxAttempt = await CandidateInterviewAttempt.max('attempt_number', {
          where: { candidate_id: candidate.id },
          paranoid: false,
          transaction,
        });
        const created = await CandidateInterviewAttempt.create(
          {
            interview_id: interviewId,
            candidate_id: candidate.id,
            slot_id: slotId,
            attempt_number: (Number(maxAttempt) || 0) + 1,
            status:
              body.status !== undefined && String(body.status).trim() !== ''
                ? String(body.status).trim().toUpperCase()
                : 'PENDING',
            remarks: body.remarks !== undefined ? body.remarks : null,
          },
          { transaction },
        );
        attemptIds.push(created.id);
      }

      if (candidate.current_status === 'NEW') {
        await candidate.update({ current_status: 'INTERVIEWING' }, { transaction });
      }
    }
  });

  const updated = await CandidateInterviewAttempt.findAll({
    where: { id: { [Op.in]: attemptIds } },
    attributes: [
      ['id', 'attempt_id'],
      'interview_id',
      'slot_id',
      'attempt_number',
      'status',
      'offer_accepted',
      'remarks',
      [Sequelize.col('slot.location'), 'slot_location'],
      [Sequelize.fn('DATE_FORMAT', Sequelize.col('slot.interview_date'), '%Y-%m-%d'), 'slot_date'],
      [Sequelize.col('candidate.id'), 'id'],
      [Sequelize.col('candidate.id'), 'candidate_id'],
      [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
      [Sequelize.col('candidate.full_name'), 'full_name'],
      [Sequelize.col('candidate.phone'), 'phone'],
      [Sequelize.col('candidate.email'), 'email'],
      [Sequelize.col('candidate.profession_applied'), 'profession_applied'],
      [Sequelize.col('candidate.target_country'), 'target_country'],
      [Sequelize.col('candidate.current_status'), 'current_status'],
    ],
    include: [
      { model: Candidate, as: 'candidate', attributes: [], required: true },
      { model: InterviewSlot, as: 'slot', attributes: [], required: false },
    ],
    order: [['id', 'ASC']],
    raw: true,
  });

  const formatted = updated.map(r => ({ ...r, offer_accepted: Boolean(r.offer_accepted) }));
  return {
    interview,
    slot,
    data: isMulti ? formatted : formatted[0],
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
