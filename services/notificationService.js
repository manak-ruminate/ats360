const AppError = require('../errors/AppError');
const { nz, toBool } = require('../utils/sanitize');
const { paginateArray } = require('../utils/pagination');
const { notifyUsers, syncUserNotifications } = require('../config/socket');
const {
  Candidate,
  CandidateDocument,
  Interview,
  Company,
  CandidateInterviewAttempt,
  CandidateHiring,
  NotificationRead,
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
  created_at: new Date().toISOString(),
});
exports.buildAlert = alert;

const SEVERITY_COLORS = { high: RED, medium: AMBER, info: BLUE };
const SEVERITY_ICONS = { high: 'alert-circle', medium: 'notifications', info: 'notifications-outline' };

exports.pushRealtimeNotification = ({
  userIds = [],
  role = null,
  broadcast = false,
  id = null,
  type = 'SYSTEM_NOTIFICATION',
  severity = 'info',
  icon = null,
  color = null,
  title,
  subtitle = '',
  tag = null,
  entity = null,
}) => {
  const safeSeverity = SEVERITY_COLORS[severity] ? severity : 'info';
  const notification = alert(
    id || `sock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    safeSeverity,
    icon || SEVERITY_ICONS[safeSeverity],
    color || SEVERITY_COLORS[safeSeverity],
    title,
    subtitle,
    tag,
    entity,
  );

  const delivery = notifyUsers({
    userIds,
    role,
    broadcast,
    notification,
    getNotifications: exports.getNotifications,
  });

  return { ...delivery, notification };
};

exports.sendSocketNotification = async (body = {}) => {
  const title = String(body.title || '').trim();
  if (!title) {
    throw new AppError('Notification title is required', 400);
  }

  const subtitle = String(body.subtitle ?? body.message ?? '').trim();
  const userIds = [];
  if (body.user_id !== undefined && body.user_id !== null && String(body.user_id).trim() !== '') {
    userIds.push(Number(body.user_id));
  }
  if (Array.isArray(body.user_ids)) {
    userIds.push(...body.user_ids.map(Number));
  }
  const cleanIds = [...new Set(userIds.filter(id => Number.isInteger(id) && id > 0))];
  const role = body.role ? String(body.role).trim().toLowerCase() : null;
  const broadcast = body.broadcast === true || (!cleanIds.length && !role);

  return exports.pushRealtimeNotification({
    userIds: cleanIds,
    role,
    broadcast,
    id: body.id || null,
    type: body.type || 'CUSTOM_NOTIFICATION',
    severity: body.severity || 'info',
    icon: body.icon || null,
    color: body.color || null,
    title,
    subtitle,
    tag: body.tag || null,
    entity: body.entity || null,
  });
};

const buildRawNotificationItems = async userId => {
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
  return items;
};

exports.getNotifications = async (userId, query = {}) => {
  const [rawItems, readRows] = await Promise.all([
    buildRawNotificationItems(userId),
    NotificationRead.findAll({
      where: { user_id: userId },
      attributes: ['notification_id', 'read_at'],
      raw: true,
    }),
  ]);

  const readMap = new Map(readRows.map(r => [r.notification_id, r.read_at]));
  const items = rawItems.map(item => {
    const readAt = readMap.get(item.id) || null;
    return {
      ...item,
      is_read: Boolean(readAt),
      read_at: readAt,
    };
  });

  const severityFilter = nz(query.severity)?.toLowerCase();
  const typeFilter = nz(query.type)?.toLowerCase();
  const isReadRaw = nz(query.is_read ?? query.unread);

  const baseFilteredItems = items.filter(item => {
    if (typeFilter && typeFilter !== 'all') {
      const alertType = String(item.type || '').toLowerCase();
      const entityType = String(item.entity?.type || '').toLowerCase();
      if (entityType !== typeFilter && alertType !== typeFilter && !alertType.includes(typeFilter)) {
        return false;
      }
    }
    if (query.unread !== undefined && String(query.unread).trim() !== '' && isReadRaw !== 'all') {
      const wantUnread = toBool(query.unread);
      if (wantUnread && item.is_read) return false;
      if (!wantUnread && !item.is_read) return false;
    } else if (query.is_read !== undefined && String(query.is_read).trim() !== '' && isReadRaw !== 'all') {
      const wantRead = toBool(query.is_read);
      if (wantRead !== item.is_read) return false;
    }
    return true;
  });

  const kpis = { total: baseFilteredItems.length, high: 0, medium: 0, info: 0 };
  baseFilteredItems.forEach(i => { kpis[i.severity] += 1; });

  const filteredItems = severityFilter && severityFilter !== 'all'
    ? baseFilteredItems.filter(item => String(item.severity || '').toLowerCase() === severityFilter)
    : baseFilteredItems;

  const summary = { high: 0, medium: 0, info: 0 };
  let unreadCount = 0;
  let unreadImportant = 0;
  filteredItems.forEach(i => {
    summary[i.severity] += 1;
    if (!i.is_read) {
      unreadCount += 1;
      if (i.severity === 'high' || i.severity === 'medium') {
        unreadImportant += 1;
      }
    }
  });

  const { data, pagination } = paginateArray(filteredItems, query, ['title', 'subtitle', 'type', 'severity', 'tag']);

  return {
    data,
    kpis,
    summary,
    unread_count: unreadCount,
    read_count: filteredItems.length - unreadCount,
    total_unread: unreadImportant,
    pagination,
  };
};

exports.markNotificationRead = async (userId, notificationId) => {
  const cleanId = nz(notificationId);
  if (!cleanId || cleanId.length > 120) {
    throw new AppError('Valid notification id is required', 400);
  }

  const now = new Date();
  await sequelize.transaction(async transaction => {
    const existing = await NotificationRead.findOne({
      where: { user_id: userId, notification_id: cleanId },
      paranoid: false,
      transaction,
    });
    if (existing) {
      if (existing.deleted_at) {
        await existing.restore({ transaction });
      }
      await existing.update({ read_at: now }, { transaction });
    } else {
      await NotificationRead.create(
        { user_id: userId, notification_id: cleanId, read_at: now },
        { transaction },
      );
    }
  });

  await syncUserNotifications(userId, exports.getNotifications);

  return {
    notification_id: cleanId,
    is_read: true,
    read_at: now.toISOString(),
  };
};

exports.markAllNotificationsRead = async (userId, body = {}) => {
  let targetIds = [];
  if (Array.isArray(body.notification_ids) && body.notification_ids.length) {
    targetIds = [...new Set(body.notification_ids.map(nz).filter(id => id && id.length <= 120))];
  } else {
    const items = await buildRawNotificationItems(userId);
    targetIds = [...new Set(items.map(i => i.id).filter(Boolean))];
  }

  const now = new Date();
  if (targetIds.length) {
    await sequelize.transaction(async transaction => {
      const existingRows = await NotificationRead.findAll({
        where: { user_id: userId, notification_id: { [Op.in]: targetIds } },
        paranoid: false,
        transaction,
      });
      const existingById = new Map(existingRows.map(r => [r.notification_id, r]));

      const toCreate = [];
      for (const notifId of targetIds) {
        const row = existingById.get(notifId);
        if (row) {
          if (row.deleted_at) await row.restore({ transaction });
          await row.update({ read_at: now }, { transaction });
        } else {
          toCreate.push({ user_id: userId, notification_id: notifId, read_at: now });
        }
      }
      if (toCreate.length) {
        await NotificationRead.bulkCreate(toCreate, { transaction });
      }
    });
  }

  await syncUserNotifications(userId, exports.getNotifications);

  return {
    marked_count: targetIds.length,
    notification_ids: targetIds,
    is_read: true,
    read_at: now.toISOString(),
  };
};
