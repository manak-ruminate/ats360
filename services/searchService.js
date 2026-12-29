const { resolveUserContext } = require('./accountUserService');
const { exactMatchCandidates, exactMatchSqlList } = require('../utils/encryption');
const {
  Candidate,
  CandidateDocument,
  Agent,
  Company,
  Interview,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

exports.globalSearch = async (userOrId, rawQuery) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const q = (rawQuery || '').trim().slice(0, 80);
  if (q.length < 2) {
    return { candidates: [], agents: [], companies: [], interviews: [] };
  }

  const like = `%${q}%`;
  const escLike = sequelize.escape(like);
  const docNumIn = exactMatchSqlList(q, v => sequelize.escape(v));

  const [candidates, agents, companies, interviews] = await Promise.all([
    Candidate.findAll({
      where: {
        user_id: userId,
        [Op.or]: [
          { full_name: { [Op.in]: exactMatchCandidates(q) } },
          { candidate_code: { [Op.in]: exactMatchCandidates(q, { uppercase: true }) } },
          { phone: { [Op.in]: exactMatchCandidates(q) } },
          { email: { [Op.in]: exactMatchCandidates(q, { caseInsensitive: true }) } },
          { profession_applied: { [Op.like]: like } },
          { target_country: { [Op.like]: like } },
          { current_status: { [Op.like]: like } },
          { '$documents.passport_number$': { [Op.in]: exactMatchCandidates(q, { uppercase: true }) } },
          { '$documents.surname$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.given_names$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.father_name$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.mother_name$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.file_number$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.aadhaar_number$': { [Op.in]: exactMatchCandidates(q) } },
          { '$documents.driving_license_no$': { [Op.in]: exactMatchCandidates(q) } },
          { '$agent.name$': { [Op.in]: exactMatchCandidates(q) } },
          sequelize.literal(`EXISTS (SELECT 1 FROM candidate_id_documents x WHERE x.candidate_id = Candidate.id AND x.deleted_at IS NULL AND x.doc_number IN (${docNumIn}))`),
          sequelize.literal(`EXISTS (SELECT 1 FROM candidate_experiences x WHERE x.candidate_id = Candidate.id AND x.deleted_at IS NULL AND x.job_title LIKE ${escLike})`),
          sequelize.literal(`EXISTS (SELECT 1 FROM candidate_education x WHERE x.candidate_id = Candidate.id AND x.deleted_at IS NULL AND x.course LIKE ${escLike})`),
        ],
      },
      attributes: [
        'id',
        'candidate_code',
        'full_name',
        'phone',
        'profession_applied',
        'target_country',
        'current_status',
        'candidate_photo_url',
        [Sequelize.col('documents.passport_number'), 'passport_number'],
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('documents.passport_expiry'), '%Y-%m-%d'), 'passport_expiry'],
        [Sequelize.col('agent.name'), 'agent_name'],
      ],
      include: [
        { model: CandidateDocument, as: 'documents', attributes: [], required: false },
        { model: Agent, as: 'agent', attributes: [], required: false },
      ],
      subQuery: false,
      order: [['id', 'DESC']],
      limit: 15,
      raw: true,
    }),

    Agent.findAll({
      where: {
        ...(isAdmin ? {} : { user_id: userId }),
        [Op.or]: [
          { name: { [Op.in]: exactMatchCandidates(q) } },
          { phone: { [Op.in]: exactMatchCandidates(q) } },
          { channel_type: { [Op.like]: like } },
        ],
      },
      attributes: [
        'id',
        'name',
        'phone',
        'channel_type',
        'photo_url',
        [
          sequelize.literal('(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL)'),
          'candidate_count',
        ],
      ],
      order: [['id', 'DESC']],
      limit: 8,
      raw: true,
    }),

    Company.findAll({
      where: {
        ...(isAdmin ? {} : { user_id: userId }),
        is_active: 1,
        [Op.or]: [
          { name: { [Op.in]: exactMatchCandidates(q) } },
          { code: { [Op.in]: exactMatchCandidates(q, { uppercase: true }) } },
          { country: { [Op.like]: like } },
        ],
      },
      attributes: [
        'id',
        'name',
        'code',
        'country',
        [
          sequelize.literal('(SELECT COUNT(*) FROM interviews i WHERE i.company_id = Company.id AND i.deleted_at IS NULL)'),
          'drive_count',
        ],
      ],
      order: [['id', 'DESC']],
      limit: 8,
      raw: true,
    }),

    Interview.findAll({
      where: {
        user_id: userId,
        [Op.or]: [
          { title: { [Op.like]: like } },
          { country: { [Op.like]: like } },
          { '$company.name$': { [Op.in]: exactMatchCandidates(q) } },
          { '$company.code$': { [Op.in]: exactMatchCandidates(q, { uppercase: true }) } },
        ],
      },
      attributes: [
        'id',
        'title',
        'country',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [Sequelize.col('company.name'), 'company_name'],
        [
          sequelize.literal('(SELECT COUNT(*) FROM candidate_interview_attempts x WHERE x.interview_id = Interview.id AND x.deleted_at IS NULL)'),
          'assigned',
        ],
      ],
      include: [{ model: Company, as: 'company', attributes: [], required: true }],
      subQuery: false,
      order: [['interview_date', 'DESC']],
      limit: 8,
      raw: true,
    }),
  ]);

  return { candidates, agents, companies, interviews };
};
