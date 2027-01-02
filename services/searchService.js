const { resolveUserContext } = require('./accountUserService');
const { filterBySearch } = require('../utils/pagination');
const {
  Candidate,
  CandidateDocument,
  CandidateIdDocument,
  CandidateExperience,
  CandidateEducation,
  Agent,
  Company,
  Interview,
  Sequelize,
  sequelize,
} = require('../models');

exports.globalSearch = async (userOrId, rawQuery) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const q = (rawQuery || '').trim().slice(0, 80);
  if (q.length < 2) {
    return { candidates: [], agents: [], companies: [], interviews: [] };
  }

  const candWhere = isAdmin ? {} : { user_id: userId };
  const agentWhere = isAdmin ? {} : { user_id: userId };
  const companyWhere = isAdmin ? { is_active: 1 } : { user_id: userId, is_active: 1 };
  const interviewWhere = isAdmin ? {} : { user_id: userId };

  const [allCandidates, allAgents, allCompanies, allInterviews] = await Promise.all([
    Candidate.findAll({
      where: candWhere,
      attributes: [
        'id',
        'candidate_code',
        'full_name',
        'phone',
        'email',
        'spouse_name',
        'profession_applied',
        'target_country',
        'current_status',
        'candidate_photo_url',
      ],
      include: [
        {
          model: CandidateDocument,
          as: 'documents',
          attributes: [
            'passport_number',
            'passport_expiry',
            'surname',
            'given_names',
            'father_name',
            'mother_name',
            'file_number',
            'aadhaar_number',
            'driving_license_no',
          ],
          required: false,
        },
        { model: Agent, as: 'agent', attributes: ['name'], required: false },
        { model: CandidateIdDocument, as: 'id_documents', attributes: ['doc_number'], required: false },
        { model: CandidateExperience, as: 'experience', attributes: ['job_title'], required: false },
        { model: CandidateEducation, as: 'education', attributes: ['course', 'university'], required: false },
      ],
      order: [['id', 'DESC']],
    }),

    Agent.findAll({
      where: agentWhere,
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
      raw: true,
    }),

    Company.findAll({
      where: companyWhere,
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
      raw: true,
    }),

    Interview.findAll({
      where: interviewWhere,
      attributes: [
        'id',
        'title',
        'country',
        [Sequelize.fn('DATE_FORMAT', Sequelize.col('Interview.interview_date'), '%Y-%m-%d'), 'interview_date'],
        [Sequelize.col('company.name'), 'company_name'],
        [Sequelize.col('company.code'), 'company_code'],
        [
          sequelize.literal('(SELECT COUNT(*) FROM candidate_interview_attempts x WHERE x.interview_id = Interview.id AND x.deleted_at IS NULL)'),
          'assigned',
        ],
      ],
      include: [{ model: Company, as: 'company', attributes: [], required: true }],
      subQuery: false,
      order: [['interview_date', 'DESC']],
      raw: true,
    }),
  ]);

  const candPlain = allCandidates.map(c => c.get({ plain: true }));
  const matchedCandidates = filterBySearch(candPlain, q, [
    'full_name',
    'candidate_code',
    'phone',
    'email',
    'spouse_name',
    'profession_applied',
    'target_country',
    'current_status',
    c => c.documents?.passport_number,
    c => c.documents?.surname,
    c => c.documents?.given_names,
    c => c.documents?.father_name,
    c => c.documents?.mother_name,
    c => c.documents?.file_number,
    c => c.documents?.aadhaar_number,
    c => c.documents?.driving_license_no,
    c => c.agent?.name,
    c => (c.id_documents || []).map(d => d.doc_number || '').join(' '),
    c => (c.experience || []).map(e => e.job_title || '').join(' '),
    c => (c.education || []).map(e => `${e.course || ''} ${e.university || ''}`).join(' '),
  ])
    .slice(0, 15)
    .map(c => ({
      id: c.id,
      candidate_code: c.candidate_code,
      full_name: c.full_name,
      phone: c.phone,
      profession_applied: c.profession_applied,
      target_country: c.target_country,
      current_status: c.current_status,
      candidate_photo_url: c.candidate_photo_url,
      passport_number: c.documents?.passport_number || null,
      passport_expiry: c.documents?.passport_expiry || null,
      agent_name: c.agent?.name || null,
    }));

  const agents = filterBySearch(allAgents, q, ['name', 'phone', 'channel_type']).slice(0, 8);
  const companies = filterBySearch(allCompanies, q, ['name', 'code', 'country']).slice(0, 8);
  const interviews = filterBySearch(allInterviews, q, ['title', 'country', 'company_name', 'company_code'])
    .slice(0, 8)
    .map(({ company_code, ...rest }) => rest);

  return { candidates: matchedCandidates, agents, companies, interviews };
};
