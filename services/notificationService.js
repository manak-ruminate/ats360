const { paginateArray } = require('../utils/pagination');
const {
  Candidate,
  CandidateDocument,
  Interview,
  Company,
  CandidateInterviewAttempt,
  CandidateHiring,
  Op,
  Sequelize,
  sequelize,
} = require('../models');

const RED = '#DC2626';
const AMBER = '#D97706';
const BLUE = '#2563EB';
const SKY = '#0284C7';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const inDays = d => (d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`);
const ago = d => (d === 0 ? 'Today' : `${plural(d, 'day')} ago`);

const alert = (id, type, severity, icon, color, title, subtitle, tag, entity) => ({
  id,
  type,
  severity,
  icon,
  color,
  title,
  subtitle,
  tag: tag || null,
  entity: entity || null,
});

exports.getNotifications = async (userId, query = {}) => {
  const [passports, noConsent, drives, pendingResults, hirings, noHiring, fresh] = await Promise.all([
    Candidate.findAll({
      where: {
        user_id: userId,
        current_status: { [Op.ne]: 'DEPLOYED' },
        '$documents.passport_expiry$': {
          [Op.ne]: null,
          [Op.lt]: sequelize.literal('DATE_ADD(CURDATE(), INTERVAL 6 MONTH)'),
        },
      },
      attributes: [
        'id',
        'full_name',
        'candidate_code',
        [Sequelize.col('documents.passport_number'), 'passport_number'],
        [sequelize.literal('DATEDIFF(documents.passport_expiry, CURDATE())'), 'days_left'],
      ],
      include: [{ model: CandidateDocument, as: 'documents', attributes: [], required: true }],
      subQuery: false,
      order: [[Sequelize.col('documents.passport_expiry'), 'ASC']],
      limit: 8,
      raw: true,
    }),

    Candidate.findAll({
      where: {
        user_id: userId,
        consent_video_url: null,
        current_status: { [Op.ne]: 'DEPLOYED' },
      },
      attributes: ['id', 'full_name', 'candidate_code'],
      order: [['id', 'DESC']],
      limit: 5,
      raw: true,
    }),

    Interview.findAll({
      where: {
        user_id: userId,
        interview_date: {
          [Op.gte]: sequelize.literal('CURDATE()'),
          [Op.lte]: sequelize.literal('DATE_ADD(CURDATE(), INTERVAL 7 DAY)'),
        },
      },
      attributes: [
        'id',
        'title',
        'country',
        [Sequelize.col('company.name'), 'company_name'],
        [sequelize.literal('DATEDIFF(Interview.interview_date, CURDATE())'), 'days_left'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'candidates'],
      ],
      include: [
        { model: Company, as: 'company', attributes: [], required: true },
        { model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false },
      ],
      group: ['Interview.id'],
      subQuery: false,
      order: [['interview_date', 'ASC']],
      limit: 5,
      raw: true,
    }),

    Interview.findAll({
      where: {
        user_id: userId,
        interview_date: { [Op.lt]: sequelize.literal('CURDATE()') },
      },
      attributes: [
        'id',
        'title',
        [Sequelize.col('company.name'), 'company_name'],
        [sequelize.literal('DATEDIFF(CURDATE(), Interview.interview_date)'), 'days_ago'],
        [Sequelize.fn('COUNT', Sequelize.col('attempts.id')), 'pending'],
      ],
      include: [
        { model: Company, as: 'company', attributes: [], required: true },
        {
          model: CandidateInterviewAttempt,
          as: 'attempts',
          where: { status: 'PENDING' },
          attributes: [],
          required: true,
        },
      ],
      group: ['Interview.id'],
      subQuery: false,
      order: [['interview_date', 'DESC']],
      limit: 5,
      raw: true,
    }),

    CandidateHiring.findAll({
      where: {
        [Op.or]: [
          { gamca_status: { [Op.in]: ['PENDING', 'UNFIT'] } },
          { ticket_url: null },
        ],
      },
      attributes: [
        'id',
        'gamca_status',
        'visa_url',
        'ticket_url',
        [Sequelize.col('candidate.id'), 'candidate_id'],
        [Sequelize.col('candidate.full_name'), 'full_name'],
        [Sequelize.col('candidate.candidate_code'), 'candidate_code'],
      ],
      include: [
        {
          model: Candidate,
          as: 'candidate',
          where: { user_id: userId, current_status: { [Op.ne]: 'DEPLOYED' } },
          attributes: [],
          required: true,
        },
      ],
      subQuery: false,
      order: [['id', 'DESC']],
      limit: 10,
      raw: true,
    }),

    Candidate.findAll({
      where: {
        user_id: userId,
        current_status: 'SELECTED',
        [Op.and]: [
          sequelize.literal('NOT EXISTS (SELECT 1 FROM candidate_hirings ch WHERE ch.candidate_id = Candidate.id AND ch.deleted_at IS NULL)'),
        ],
      },
      attributes: ['id', 'full_name', 'candidate_code'],
      order: [['id', 'DESC']],
      limit: 5,
      raw: true,
    }),

    Candidate.findAll({
      where: { user_id: userId, current_status: 'NEW' },
      attributes: [
        'id',
        'full_name',
        'candidate_code',
        'profession_applied',
        [sequelize.literal('DATEDIFF(CURDATE(), DATE(Candidate.created_at))'), 'days_ago'],
      ],
      order: [['id', 'DESC']],
      limit: 3,
      raw: true,
    }),
  ]);

  const items = [];

  passports.forEach(p => {
    const d = Number(p.days_left);
    const who = `${p.candidate_code}${p.passport_number ? ` • ${p.passport_number}` : ''}`;
    if (d < 0) {
      items.push(alert(
        `pp-${p.id}`, 'PASSPORT_EXPIRED', 'high', 'alert-circle', RED,
        `${p.full_name}: passport expired`, who, `${plural(Math.abs(d), 'day')} ago`,
        { type: 'candidate', id: p.id },
      ));
    } else {
      items.push(alert(
        `pp-${p.id}`, 'PASSPORT_EXPIRING', 'medium', 'time', AMBER,
        `${p.full_name}: passport expiring`, who,
        d < 60 ? `${plural(d, 'day')} left` : `${plural(Math.round(d / 30), 'month')} left`,
        { type: 'candidate', id: p.id },
      ));
    }
  });

  drives.forEach(i => {
    items.push(alert(
      `drive-${i.id}`, 'UPCOMING_INTERVIEW', i.days_left <= 1 ? 'high' : 'medium', 'calendar', SKY,
      `${i.company_name}: ${i.title}`, `${i.country} • ${plural(Number(i.candidates), 'candidate')} assigned`,
      inDays(Number(i.days_left)), { type: 'interview', id: i.id },
    ));
  });

  pendingResults.forEach(i => {
    items.push(alert(
      `res-${i.id}`, 'RESULTS_PENDING', 'medium', 'hourglass', AMBER,
      `Update results: ${i.company_name}`, `${i.title} • ${plural(Number(i.pending), 'candidate')} still pending`,
      ago(Number(i.days_ago)), { type: 'interview', id: i.id },
    ));
  });

  hirings.forEach(h => {
    const entity = { type: 'candidate', id: h.candidate_id };
    if (h.gamca_status === 'UNFIT') {
      items.push(alert(
        `gam-${h.id}`, 'GAMCA_UNFIT', 'high', 'medkit', RED,
        `${h.full_name}: GAMCA unfit`, `${h.candidate_code} • medical report needs review`, 'Unfit', entity,
      ));
    } else if (h.gamca_status === 'PENDING') {
      items.push(alert(
        `gam-${h.id}`, 'GAMCA_PENDING', 'medium', 'medkit-outline', AMBER,
        `${h.full_name}: GAMCA pending`, `${h.candidate_code} • medical result not received`, 'Pending', entity,
      ));
    } else {
      const missing = [!h.visa_url && 'visa', !h.ticket_url && 'ticket'].filter(Boolean).join(' and ');
      items.push(alert(
        `dep-${h.id}`, 'PENDING_DEPLOYMENT', 'info', 'airplane', BLUE,
        `${h.full_name}: awaiting ${missing}`, `${h.candidate_code} • GAMCA fit`, 'Deployment', entity,
      ));
    }
  });

  noConsent.forEach(c => {
    items.push(alert(
      `con-${c.id}`, 'NO_CONSENT', 'medium', 'videocam-outline', AMBER,
      `${c.full_name}: consent video missing`, `${c.candidate_code} • needed before interview`, 'Missing',
      { type: 'candidate', id: c.id },
    ));
  });

  noHiring.forEach(c => {
    items.push(alert(
      `sel-${c.id}`, 'ADD_HIRING', 'info', 'briefcase-outline', BLUE,
      `${c.full_name}: selected`, `${c.candidate_code} • add hiring and deployment details`, 'Next step',
      { type: 'candidate', id: c.id },
    ));
  });

  fresh.forEach(c => {
    items.push(alert(
      `new-${c.id}`, 'NEW_CANDIDATE', 'info', 'person-add-outline', BLUE,
      `New candidate: ${c.full_name}`, `${c.candidate_code} • ${c.profession_applied || 'General'}`,
      ago(Number(c.days_ago)), { type: 'candidate', id: c.id },
    ));
  });

  const order = { high: 0, medium: 1, info: 2 };
  items.sort((a, b) => order[a.severity] - order[b.severity]);

  const summary = { high: 0, medium: 0, info: 0 };
  items.forEach(i => { summary[i.severity] += 1; });

  const { data, pagination } = paginateArray(items, query, ['title', 'subtitle', 'type', 'severity', 'tag']);

  return {
    data,
    summary,
    total_unread: summary.high + summary.medium,
    pagination,
  };
};
