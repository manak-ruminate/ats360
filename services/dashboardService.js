const AppError = require('../errors/AppError');
const { toNumber, nz } = require('../utils/sanitize');
const { resolveUserContext } = require('./accountUserService');
const {
  Candidate,
  CandidateDocument,
  Agent,
  Company,
  Interview,
  InterviewSlot,
  CandidateInterviewAttempt,
  CandidateHiring,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const parseOptionalInt = (raw, label, min = 1, max = 999999999) => {
  const clean = nz(raw);
  if (!clean || clean.toUpperCase() === 'ALL') return null;
  const num = Number(clean);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new AppError(`Valid ${label} is required`, 400);
  }
  return num;
};

const addYearMonthCond = (clauses, colName, year, month) => {
  if (year) clauses.push(Sequelize.where(Sequelize.fn('YEAR', Sequelize.col(colName)), year));
  if (month) clauses.push(Sequelize.where(Sequelize.fn('MONTH', Sequelize.col(colName)), month));
};

const buildWhereWithAnd = (base, andClauses) => (
  andClauses.length ? { ...base, [Op.and]: andClauses } : base
);

exports.getDashboardStats = async (userOrId, query = {}) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const year = parseOptionalInt(query.year, 'year', 2000, 2100);
  const month = parseOptionalInt(query.month, 'month', 1, 12);
  const companyId = parseOptionalInt(query.company_id, 'company_id');
  const agentId = parseOptionalInt(query.agent_id, 'agent_id');
  const countryRaw = nz(query.country);
  const country = countryRaw && countryRaw.toUpperCase() !== 'ALL' ? countryRaw : null;

  const agentWhere = isAdmin ? {} : { user_id: userId };
  if (agentId) agentWhere.id = agentId;

  const companyWhere = isAdmin ? { is_active: 1 } : { user_id: userId, is_active: 1 };
  if (companyId) companyWhere.id = companyId;
  if (country) companyWhere.country = country;

  const candBase = { user_id: userId };
  if (agentId) candBase.agent_id = agentId;
  if (country) candBase.target_country = country;

  const hasExtraCandFilter = Boolean(year || month || companyId);
  const buildCandWhereForAlias = alias => {
    const clauses = [];
    addYearMonthCond(clauses, `${alias}.created_at`, year, month);
    if (companyId) {
      clauses.push(
        sequelize.literal(
          `EXISTS (SELECT 1 FROM candidate_interview_attempts cia JOIN interviews i ON i.id = cia.interview_id WHERE cia.candidate_id = \`${alias}\`.id AND cia.deleted_at IS NULL AND i.deleted_at IS NULL AND i.company_id = ${Number(companyId)})`,
        ),
      );
    }
    return buildWhereWithAnd(candBase, clauses);
  };

  const candAnd = [];
  addYearMonthCond(candAnd, 'Candidate.created_at', year, month);
  if (companyId) {
    candAnd.push(
      sequelize.literal(
        `EXISTS (SELECT 1 FROM candidate_interview_attempts cia JOIN interviews i ON i.id = cia.interview_id WHERE cia.candidate_id = Candidate.id AND cia.deleted_at IS NULL AND i.deleted_at IS NULL AND i.company_id = ${Number(companyId)})`,
      ),
    );
  }
  const candWhere = buildCandWhereForAlias('Candidate');
  const includedCandWhere = buildCandWhereForAlias('candidate');
  const includedCandsWhere = buildCandWhereForAlias('candidates');

  const interviewBase = { user_id: userId };
  if (companyId) interviewBase.company_id = companyId;
  if (country) interviewBase.country = country;
  const buildInterviewWhereForAlias = alias => {
    const clauses = [];
    addYearMonthCond(clauses, `${alias}.interview_date`, year, month);
    return buildWhereWithAnd(interviewBase, clauses);
  };
  const interviewWhere = buildInterviewWhereForAlias('Interview');
  const includedInterviewWhere = buildInterviewWhereForAlias('interview');
  const includedInterviewsWhere = buildInterviewWhereForAlias('interviews');

  const slotAnd = [];
  addYearMonthCond(slotAnd, 'InterviewSlot.interview_date', year, month);
  const upcomingSlotWhere = buildWhereWithAnd(
    { user_id: userId, interview_date: { [Op.gte]: sequelize.literal('CURDATE()') } },
    slotAnd,
  );
  const locationSlotWhere = buildWhereWithAnd({ user_id: userId }, slotAnd);

  const hiringAnd = [];
  addYearMonthCond(hiringAnd, 'CandidateHiring.hiring_date', year, month);
  const hiringWhere = buildWhereWithAnd({}, hiringAnd);

  const attemptCandidateInclude = (agentId || country || hasExtraCandFilter)
    ? [{ model: Candidate, as: 'candidate', where: includedCandWhere, attributes: [], required: true }]
    : [];

  let monthAnchorDate = 'CURDATE()';
  if (year || month) {
    const refNow = new Date();
    const y = year || refNow.getFullYear();
    const m = month || 12;
    monthAnchorDate = sequelize.escape(`${y}-${String(m).padStart(2, '0')}-01`);
  }

  const [
    statusRows,
    agentTotal,
    compTotal,
    driveTotal,
    countryRows,
    recent,
    monthRows,
    sourceRows,
    professionRows,
    topAgents,
    topCompanies,
    upcoming,
    outcomeRows,
    hiringRow,
    expiryRow,
    consentTotal,
    passportMissingTotal,
    expiring,
    locationRows,
  ] = await Promise.all([
    Candidate.findAll({
      where: candWhere,
      attributes: ['current_status', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['current_status'],
      raw: true,
    }),

    Agent.count({ where: agentWhere }),
    Company.count({ where: companyWhere }),
    Interview.count({ where: interviewWhere }),

    Candidate.findAll({
      where: buildWhereWithAnd(
        { ...candBase, target_country: country || { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
        candAnd,
      ),
      attributes: ['target_country', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['target_country'],
      order: [[Sequelize.literal('count'), 'DESC']],
      limit: 6,
      raw: true,
    }),

    Candidate.findAll({
      where: candWhere,
      attributes: [
        'id', 'candidate_code', 'full_name', 'profession_applied',
        'target_country', 'current_status', 'candidate_photo_url', 'created_at',
      ],
      order: [['id', 'DESC']],
      limit: 5,
      raw: true,
    }),

    Candidate.findAll({
      where: buildWhereWithAnd(
        {
          ...candBase,
          created_at: {
            [Op.gte]: sequelize.literal(`DATE_SUB(DATE_FORMAT(${monthAnchorDate}, '%Y-%m-01'), INTERVAL 5 MONTH)`),
            [Op.lt]: sequelize.literal(`DATE_ADD(DATE_FORMAT(${monthAnchorDate}, '%Y-%m-01'), INTERVAL 1 MONTH)`),
          },
        },
        companyId ? [candAnd[candAnd.length - 1]] : [],
      ),
      attributes: [
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m'), 'ym'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: [Sequelize.literal('ym')],
      raw: true,
    }),

    Candidate.findAll({
      where: candWhere,
      attributes: ['source_type', [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']],
      group: ['source_type'],
      order: [[Sequelize.literal('count'), 'DESC']],
      raw: true,
    }),

    Candidate.findAll({
      where: buildWhereWithAnd(
        { ...candBase, profession_applied: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
        candAnd,
      ),
      attributes: [
        ['profession_applied', 'name'],
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count'],
      ],
      group: ['profession_applied'],
      order: [[Sequelize.literal('count'), 'DESC']],
      limit: 6,
      raw: true,
    }),

    Agent.findAll({
      where: agentWhere,
      attributes: [
        'id',
        'name',
        'photo_url',
        'channel_type',
        [Sequelize.fn('COUNT', Sequelize.col('candidates.id')), 'candidates'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status IN ('SELECTED','DEPLOYED')), 0)"), 'selected'],
        [Sequelize.literal("COALESCE(SUM(candidates.current_status = 'DEPLOYED'), 0)"), 'deployed'],
      ],
      include: [{
        model: Candidate,
        as: 'candidates',
        where: Object.keys(candBase).length > 1 || hasExtraCandFilter ? includedCandsWhere : undefined,
        attributes: [],
        required: false,
      }],
      group: ['Agent.id'],
      having: sequelize.literal('candidates > 0'),
      order: [
        [Sequelize.literal('candidates'), 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 5,
      subQuery: false,
      raw: true,
    }),

    Company.findAll({
      where: companyWhere,
      attributes: [
        'id',
        'name',
        'code',
        'country',
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('interviews.id'))), 'drives'],
        [Sequelize.fn('COUNT', Sequelize.col('interviews.attempts.id')), 'assigned'],
        [Sequelize.literal("COALESCE(SUM(`interviews->attempts`.status = 'SELECTED'), 0)"), 'selected'],
      ],
      include: [
        {
          model: Interview,
          as: 'interviews',
          where: year || month || country ? includedInterviewsWhere : undefined,
          attributes: [],
          required: false,
          include: [{ model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false }],
        },
      ],
      group: ['Company.id'],
      having: sequelize.literal('drives > 0'),
      order: [
        [Sequelize.literal('selected'), 'DESC'],
        [Sequelize.literal('drives'), 'DESC'],
      ],
      limit: 5,
      subQuery: false,
      raw: true,
    }),

    InterviewSlot.findAll({
      where: upcomingSlotWhere,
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
          where: companyId || country ? interviewBase : undefined,
          attributes: [],
          required: true,
          include: [{ model: Company, as: 'company', attributes: [], required: true }],
        },
        {
          model: CandidateInterviewAttempt,
          as: 'attempts',
          attributes: [],
          required: Boolean(agentId),
          include: agentId ? [{ model: Candidate, as: 'candidate', where: { agent_id: agentId }, attributes: [], required: true }] : [],
        },
      ],
      group: ['InterviewSlot.id'],
      order: [['interview_date', 'ASC']],
      limit: 5,
      subQuery: false,
      raw: true,
    }),

    CandidateInterviewAttempt.findAll({
      attributes: [
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('CandidateInterviewAttempt.id')), 'count'],
      ],
      include: [
        { model: Interview, as: 'interview', where: includedInterviewWhere, attributes: [], required: true },
        ...attemptCandidateInclude,
      ],
      group: ['CandidateInterviewAttempt.status'],
      raw: true,
    }),

    CandidateHiring.findOne({
      where: hiringWhere,
      attributes: [
        [Sequelize.fn('COUNT', Sequelize.col('CandidateHiring.id')), 'total'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'PENDING'), 0)"), 'gamca_pending'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'FIT'), 0)"), 'gamca_fit'],
        [Sequelize.literal("COALESCE(SUM(CandidateHiring.gamca_status = 'UNFIT'), 0)"), 'gamca_unfit'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.offer_letter_url IS NOT NULL), 0)'), 'offer'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.visa_url IS NOT NULL), 0)'), 'visa'],
        [Sequelize.literal('COALESCE(SUM(CandidateHiring.ticket_url IS NOT NULL), 0)'), 'ticket'],
      ],
      include: [{ model: Candidate, as: 'candidate', where: includedCandWhere, attributes: [], required: true }],
      raw: true,
    }),

    Candidate.findOne({
      where: buildWhereWithAnd({ ...candBase, current_status: { [Op.ne]: 'DEPLOYED' } }, candAnd),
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
      where: buildWhereWithAnd(
        { ...candBase, consent_video_url: null, current_status: { [Op.ne]: 'DEPLOYED' } },
        candAnd,
      ),
    }),

    Candidate.count({
      where: buildWhereWithAnd(
        {
          ...candBase,
          [Op.or]: [
            { '$documents.id$': null },
            { '$documents.passport_number$': null },
          ],
        },
        candAnd,
      ),
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: false }],
    }),

    Candidate.findAll({
      where: buildWhereWithAnd(
        {
          ...candBase,
          current_status: { [Op.ne]: 'DEPLOYED' },
          '$documents.passport_expiry$': {
            [Op.ne]: null,
            [Op.lt]: sequelize.literal('DATE_ADD(CURDATE(), INTERVAL 6 MONTH)'),
          },
        },
        candAnd,
      ),
      attributes: [
        'id',
        'full_name',
        'candidate_code',
        'candidate_photo_url',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('documents.passport_expiry'), '%Y-%m-%d'), 'passport_expiry'],
        [sequelize.literal('DATEDIFF(documents.passport_expiry, CURDATE())'), 'days_left'],
      ],
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: true }],
      order: [[Sequelize.col('documents.passport_expiry'), 'ASC']],
      limit: 6,
      subQuery: false,
      raw: true,
    }),

    InterviewSlot.findAll({
      where: locationSlotWhere,
      attributes: [
        'location',
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('InterviewSlot.id'))), 'days'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'candidates'],
        [Sequelize.literal("COALESCE(SUM(attempts.status = 'SELECTED'), 0)"), 'selected'],
        [Sequelize.literal("COALESCE(SUM(attempts.status = 'REJECTED'), 0)"), 'rejected'],
        [Sequelize.literal("COALESCE(SUM(attempts.status = 'ABSENT'), 0)"), 'absent'],
        [Sequelize.literal("COALESCE(SUM(attempts.status = 'PENDING'), 0)"), 'pending'],
      ],
      include: [
        ...(companyId || country
          ? [{ model: Interview, as: 'interview', where: interviewBase, attributes: [], required: true }]
          : []),
        {
          model: CandidateInterviewAttempt,
          as: 'attempts',
          attributes: [],
          required: Boolean(agentId),
          include: agentId ? [{ model: Candidate, as: 'candidate', where: { agent_id: agentId }, attributes: [], required: true }] : [],
        },
      ],
      group: ['InterviewSlot.location'],
      order: [
        [Sequelize.literal('candidates'), 'DESC'],
        [Sequelize.literal('days'), 'DESC'],
      ],
      limit: 10,
      subQuery: false,
      raw: true,
    }),
  ]);

  const stats = { total_candidates: 0, new: 0, interviewing: 0, selected: 0, rejected: 0, deployed: 0 };
  statusRows.forEach(r => {
    stats.total_candidates += toNumber(r.count);
    const key = String(r.current_status).toLowerCase();
    if (stats[key] !== undefined) stats[key] = toNumber(r.count);
  });

  const byMonth = {};
  monthRows.forEach(r => {
    byMonth[r.ym] = toNumber(r.count);
  });
  const monthly = [];
  const now = new Date();
  const endYear = year || now.getFullYear();
  const endMonthZero = (month ? month - 1 : (year ? 11 : now.getMonth()));
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(endYear, endMonthZero - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthly.push({ month: ym, label: MONTHS[d.getMonth()], count: byMonth[ym] || 0 });
  }

  const out = { pending: 0, selected: 0, rejected: 0, absent: 0 };
  outcomeRows.forEach(r => {
    out[String(r.status).toLowerCase()] = toNumber(r.count);
  });
  const decided = out.selected + out.rejected + out.absent;

  const h = hiringRow || {};
  const ex = expiryRow || {};

  return {
    counts: {
      ...stats,
      agents: toNumber(agentTotal),
      companies: toNumber(compTotal),
      interviews: toNumber(driveTotal),
    },
    country_breakdown: countryRows.map(r => ({ target_country: r.target_country, count: toNumber(r.count) })),
    recent_candidates: recent,
    monthly,
    this_month: monthly[5].count,
    last_month: monthly[4].count,
    sources: sourceRows.map(r => ({ source_type: r.source_type, count: toNumber(r.count) })),
    professions: professionRows.map(r => ({ name: r.name, count: toNumber(r.count) })),
    top_agents: topAgents.map(r => {
      const candidates = toNumber(r.candidates);
      const selected = toNumber(r.selected);
      const deployed = toNumber(r.deployed);
      const selection_rate = pct(selected, candidates);
      return {
        ...r,
        candidates,
        selected,
        deployed,
        rate: selection_rate,
        selection_rate,
      };
    }),
    top_companies: topCompanies.map(r => {
      const drives = toNumber(r.drives);
      const assigned = toNumber(r.assigned);
      const selected = toNumber(r.selected);
      const selection_rate = pct(selected, assigned);
      return {
        ...r,
        drives,
        assigned,
        selected,
        rate: selection_rate,
        selection_rate,
      };
    }),
    upcoming_interviews: upcoming.map(r => ({
      ...r,
      days_left: toNumber(r.days_left),
      candidates: toNumber(r.candidates),
    })),
    locations: locationRows.map(r => {
      const selected = toNumber(r.selected);
      const rejected = toNumber(r.rejected);
      const absent = toNumber(r.absent);
      const pending = toNumber(r.pending);
      return {
        location: r.location,
        days: toNumber(r.days),
        candidates: toNumber(r.candidates),
        selected,
        rejected,
        absent,
        pending,
        selection_rate: pct(selected, selected + rejected + absent),
      };
    }),
    interview_outcomes: { ...out, total: decided + out.pending, selection_rate: pct(out.selected, decided) },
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
      missing_consent: toNumber(consentTotal),
      missing_passport: toNumber(passportMissingTotal),
    },
    expiring_passports: expiring.map(r => ({ ...r, days_left: toNumber(r.days_left) })),
  };
};
