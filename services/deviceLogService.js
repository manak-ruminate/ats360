const AppError = require('../errors/AppError');
const { nz } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { resolveUserContext } = require('./accountUserService');
const { emitUserProfileRefresh } = require('../config/socket');
const { Device, LogInfo, User, Op } = require('../models');

const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

const parseBinaryFlag = (val, fieldName) => {
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === 0 || val === 1) return val;
  const s = String(val ?? '').trim().toLowerCase();
  if (s === '1' || s === 'true') return 1;
  if (s === '0' || s === 'false') return 0;
  throw new AppError(`Valid ${fieldName} (0 or 1) is required`, 400);
};

const resolveTargetUserId = async rawUserId => {
  const clean = nz(rawUserId);
  if (!clean) {
    throw new AppError('Valid user_id is required', 400);
  }
  const numericId = Number(clean);
  if (Number.isInteger(numericId) && numericId > 0) {
    const user = await User.findByPk(numericId, { attributes: ['id'], paranoid: false, raw: true });
    if (!user) {
      throw new AppError('User not found', 404);
    }
  }
  return clean;
};

const attachUserInfo = async rows => {
  if (!rows.length) return rows;
  const userIds = [
    ...new Set(
      rows
        .map(r => Number(r.user_id))
        .filter(id => Number.isInteger(id) && id > 0),
    ),
  ];
  const users = userIds.length
    ? await User.findAll({
        where: { id: { [Op.in]: userIds } },
        attributes: ['id', 'name', 'email', 'role', 'role_id'],
        paranoid: false,
        raw: true,
      })
    : [];
  const byId = new Map(users.map(u => [String(u.id), u]));

  return rows.map(row => {
    const u = byId.get(String(row.user_id)) || null;
    return {
      ...row,
      user_name: u?.name || null,
      user_email: u?.email || null,
      user_role: u?.role || null,
      role_id: u?.role_id ?? null,
    };
  });
};

const buildUserSearchIds = async search => {
  const matchedUsers = await User.findAll({
    where: {
      [Op.or]: [
        { name: { [Op.in]: exactMatchCandidates(search) } },
        { email: { [Op.in]: exactMatchCandidates(search, { caseInsensitive: true }) } },
      ],
    },
    attributes: ['id'],
    paranoid: false,
    raw: true,
  });
  return matchedUsers.map(u => String(u.id));
};

exports.listDevices = async (userOrId, query = {}, options = {}) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const { page, limit, offset, search } = parsePagination(query);

  const baseWhere = {};
  if (options.ownOnly || !isAdmin) {
    baseWhere.user_id = String(userId);
  } else {
    const qUserId = nz(query.user_id);
    if (qUserId && qUserId.toUpperCase() !== 'ALL') {
      baseWhere.user_id = String(qUserId);
    }
  }

  const platform = nz(query.platform);
  if (platform && platform.toUpperCase() !== 'ALL') {
    baseWhere.platform = platform.toLowerCase();
  }
  const brand = nz(query.brand);
  if (brand && brand.toUpperCase() !== 'ALL') {
    baseWhere.brand = brand;
  }

  const where = { ...baseWhere };
  const activeRaw = nz(query.device_active);
  const hasActiveFilter = Boolean(activeRaw && activeRaw.toUpperCase() !== 'ALL');
  if (hasActiveFilter) {
    if (activeRaw !== '0' && activeRaw !== '1') {
      throw new AppError('Valid device_active (0 or 1) is required', 400);
    }
    where.device_active = Number(activeRaw);
  }

  if (search) {
    const allRows = await Device.findAll({
      where: baseWhere,
      order: [['id', 'DESC']],
      raw: true,
    });
    const enrichedAll = await attachUserInfo(allRows);
    const searchMatched = filterBySearch(enrichedAll, search, [
      'user_id', 'device_id', 'imel_code', 'mobile_version', 'device_name',
      'brand', 'manufacturer', 'model', 'platform', 'os_version', 'app_version',
      'bundle_id', 'fcm_token', 'user_name', 'user_email',
    ]);
    const totalAll = searchMatched.length;
    const activeCount = searchMatched.filter(r => Number(r.device_active) === 1).length;
    const statusMatched = hasActiveFilter
      ? searchMatched.filter(r => Number(r.device_active) === Number(activeRaw))
      : searchMatched;
    const pageRows = statusMatched.slice(offset, offset + limit);
    return {
      data: pageRows.map(r => ({ ...r, is_emulator: Boolean(r.is_emulator) })),
      kpis: {
        total: totalAll,
        active: activeCount,
        inactive: Math.max(0, totalAll - activeCount),
      },
      pagination: buildPaginationMeta(page, limit, statusMatched.length, pageRows.length),
    };
  }

  const [{ count: total, rows }, totalAll, activeCount] = await Promise.all([
    Device.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit,
      offset,
      raw: true,
    }),
    Device.count({ where: baseWhere }),
    Device.count({ where: { ...baseWhere, device_active: 1 } }),
  ]);

  const enriched = await attachUserInfo(rows);
  return {
    data: enriched.map(r => ({ ...r, is_emulator: Boolean(r.is_emulator) })),
    kpis: {
      total: totalAll,
      active: activeCount,
      inactive: Math.max(0, totalAll - activeCount),
    },
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.listLogInfo = async (userOrId, query = {}) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const { page, limit, offset, search } = parsePagination(query);

  const where = {};
  if (!isAdmin) {
    where.user_id = String(userId);
  } else {
    const qUserId = nz(query.user_id);
    if (qUserId && qUserId.toUpperCase() !== 'ALL') {
      where.user_id = String(qUserId);
    }
  }

  const type = nz(query.type);
  if (type && type.toUpperCase() !== 'ALL') {
    where.type = type;
  }

  const loginBy = nz(query.login_by);
  if (loginBy && loginBy.toUpperCase() !== 'ALL') {
    where.login_by = loginBy;
  }

  const date = nz(query.date);
  const fromDate = nz(query.from_date);
  const toDate = nz(query.to_date);

  if (date) {
    if (!isDay(date)) throw new AppError('Invalid date format. Use YYYY-MM-DD', 400);
    where.created_at = date;
  } else if (fromDate || toDate) {
    if (fromDate && !isDay(fromDate)) throw new AppError('Invalid from_date format. Use YYYY-MM-DD', 400);
    if (toDate && !isDay(toDate)) throw new AppError('Invalid to_date format. Use YYYY-MM-DD', 400);
    where.created_at = {
      ...(fromDate ? { [Op.gte]: fromDate } : {}),
      ...(toDate ? { [Op.lte]: toDate } : {}),
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  if (search) {
    const allRows = await LogInfo.findAll({
      where,
      order: [['id', 'DESC']],
      raw: true,
    });
    const enrichedAll = await attachUserInfo(allRows);
    const matched = filterBySearch(enrichedAll, search, [
      'user_id', 'empCode', 'ip', 'type', 'login_by', 'user_name', 'user_email',
    ]);
    const todayCount = matched.filter(r => String(r.created_at || '').slice(0, 10) === today).length;
    const pageRows = matched.slice(offset, offset + limit);
    return {
      data: pageRows,
      kpis: {
        total: matched.length,
        today: todayCount,
      },
      pagination: buildPaginationMeta(page, limit, matched.length, pageRows.length),
    };
  }

  const [{ count: total, rows }, todayCount] = await Promise.all([
    LogInfo.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit,
      offset,
      raw: true,
    }),
    LogInfo.count({
      where: {
        ...(isAdmin ? {} : { user_id: String(userId) }),
        created_at: today,
      },
    }),
  ]);

  return {
    data: await attachUserInfo(rows),
    kpis: {
      total,
      today: todayCount,
    },
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

const DEVICE_NULLABLE_STRING_FIELDS = [
  'device_id',
  'brand',
  'manufacturer',
  'model',
  'os_version',
  'app_version',
  'build_number',
  'bundle_id',
  'fcm_token',
];

const DEVICE_REQUIRED_STRING_FIELDS = ['mobile_version', 'device_name'];

exports.updateDevice = async (id, body = {}) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid device id is required', 400);
  }

  const existing = await Device.findByPk(numericId);
  if (!existing) {
    throw new AppError('Device not found', 404);
  }

  const updates = {};
  if (body.user_id !== undefined) {
    updates.user_id = await resolveTargetUserId(body.user_id);
  }

  if (body.imel_code !== undefined || body.imei_code !== undefined) {
    const rawImel = body.imel_code !== undefined ? body.imel_code : body.imei_code;
    updates.imel_code = nz(rawImel) ?? '';
  }

  for (const field of DEVICE_REQUIRED_STRING_FIELDS) {
    if (body[field] !== undefined) {
      updates[field] = nz(body[field]) ?? '';
    }
  }

  for (const field of DEVICE_NULLABLE_STRING_FIELDS) {
    if (body[field] !== undefined) {
      updates[field] = nz(body[field]);
    }
  }

  if (body.platform !== undefined) {
    const p = nz(body.platform);
    updates.platform = p ? p.toLowerCase() : null;
  }

  if (body.device_active !== undefined) {
    updates.device_active = parseBinaryFlag(body.device_active, 'device_active');
  }

  if (body.is_emulator !== undefined) {
    updates.is_emulator = parseBinaryFlag(body.is_emulator, 'is_emulator');
  }

  if (!Object.keys(updates).length) {
    throw new AppError('Provide at least one field to update', 400);
  }

  const prevUserId = existing.user_id;
  await existing.update(updates);
  const [enriched] = await attachUserInfo([existing.get({ plain: true })]);
  emitUserProfileRefresh([prevUserId, existing.user_id]).catch(() => {});
  return { ...enriched, is_emulator: Boolean(enriched.is_emulator) };
};

exports.updateLogInfo = async (id, body = {}) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid log id is required', 400);
  }

  const existing = await LogInfo.findByPk(numericId);
  if (!existing) {
    throw new AppError('Log entry not found', 404);
  }

  const updates = {};
  if (body.user_id !== undefined) {
    updates.user_id = await resolveTargetUserId(body.user_id);
  }
  if (body.empCode !== undefined || body.emp_code !== undefined) {
    const rawEmp = body.empCode !== undefined ? body.empCode : body.emp_code;
    updates.empCode = nz(rawEmp);
  }
  if (body.ip !== undefined) {
    updates.ip = nz(body.ip);
  }
  if (body.type !== undefined) {
    updates.type = nz(body.type);
  }
  if (body.login_by !== undefined) {
    const cleanLoginBy = nz(body.login_by);
    if (!cleanLoginBy) {
      throw new AppError('login_by cannot be empty', 400);
    }
    updates.login_by = cleanLoginBy.slice(0, 32);
  }

  if (!Object.keys(updates).length) {
    throw new AppError('Provide at least one field to update', 400);
  }

  updates.updated_at = new Date();
  await existing.update(updates);
  const [enriched] = await attachUserInfo([existing.get({ plain: true })]);
  return enriched;
};
