const bcrypt = require('bcryptjs');
const AppError = require('../errors/AppError');
const { toBool } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { normalizeEmail, assertEmailAvailable, DEFAULT_USER_PASSWORD } = require('./accountUserService');
const { extractPermissionUpdates, pickPermissionFlags } = require('./permissionService');
const { emitUserProfileRefresh } = require('../config/socket');
const { User, Role, Permission, Device, SystemSetting, Op, sequelize } = require('../models');

const SUB_USER_ROLE_ID = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_PUBLIC_FIELDS = [
  'id',
  'name',
  'email',
  'role',
  'role_id',
  'is_active',
  'created_by',
  'update_by',
  'created_at',
  'updated_at',
  'deleted_at',
];

const resolveRoleInfo = async ({ role, role_id }, transaction = null) => {
  const hasRoleId = role_id !== undefined && role_id !== null && String(role_id).trim() !== '';
  const hasRoleName = role !== undefined && role !== null && String(role).trim() !== '';

  if (hasRoleId) {
    const found = await Role.findOne({
      where: { id: Number(role_id), is_active: 1 },
      attributes: ['id', 'name'],
      transaction,
      raw: true,
    });
    if (!found) {
      throw new AppError('Valid role_id is required', 400);
    }
    return {
      role: hasRoleName ? String(role).trim() : found.name,
      role_id: found.id,
    };
  }

  if (hasRoleName) {
    const cleanRole = String(role).trim();
    const found = await Role.findOne({
      where: { name: cleanRole.toLowerCase(), is_active: 1 },
      attributes: ['id', 'name'],
      transaction,
      raw: true,
    });
    return {
      role: found ? found.name : cleanRole,
      role_id: role_id === null ? null : (found?.id ?? null),
    };
  }

  const defaultRole = await Role.findOne({
    where: { id: SUB_USER_ROLE_ID, is_active: 1 },
    attributes: ['id', 'name'],
    transaction,
    raw: true,
  });

  return {
    role: defaultRole ? defaultRole.name : 'user',
    role_id: role_id === null ? null : (defaultRole?.id ?? SUB_USER_ROLE_ID),
  };
};

const formatUser = (userInstance, devices = []) => {
  const plain = userInstance.get ? userInstance.get({ plain: true }) : userInstance;
  return {
    id: plain.id,
    name: plain.name,
    email: plain.email,
    role: plain.role,
    role_id: plain.role_id,
    is_active: Number(plain.is_active ?? 1),
    created_by: plain.created_by ?? null,
    update_by: plain.update_by ?? null,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    deleted_at: plain.deleted_at ?? null,
    device: devices[0] || null,
    devices,
    permission: pickPermissionFlags(plain.permission),
  };
};

const loadDevicesMap = async userIds => {
  const cleanIds = [...new Set(userIds.map(id => String(id)).filter(Boolean))];
  if (!cleanIds.length) return new Map();

  const rows = await Device.findAll({
    where: { user_id: { [Op.in]: cleanIds } },
    order: [
      ['device_active', 'DESC'],
      ['updated_at', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });

  const map = new Map();
  rows.forEach(row => {
    const formatted = { ...row, is_emulator: Boolean(row.is_emulator) };
    const key = String(row.user_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(formatted);
  });
  return map;
};

const fetchUser = async (id, transaction = null) => User.findByPk(id, {
  attributes: USER_PUBLIC_FIELDS,
  include: [{ model: Permission, as: 'permission', required: false }],
  transaction,
});

exports.listUsers = async (query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const where = { role_id: SUB_USER_ROLE_ID };

  if (query.is_active !== undefined && String(query.is_active).trim() !== '' && String(query.is_active).toUpperCase() !== 'ALL') {
    where.is_active = toBool(query.is_active) ? 1 : 0;
  }

  if (search) {
    const allRows = await User.findAll({
      where,
      attributes: USER_PUBLIC_FIELDS,
      include: [{ model: Permission, as: 'permission', required: false }],
      order: [['id', 'DESC']],
    });
    const matched = filterBySearch(allRows.map(r => r.get({ plain: true })), search, ['name', 'email', 'role']);
    const pageRows = matched.slice(offset, offset + limit);
    const devicesByUser = await loadDevicesMap(pageRows.map(r => r.id));
    return {
      data: pageRows.map(row => formatUser(row, devicesByUser.get(String(row.id)) || [])),
      pagination: buildPaginationMeta(page, limit, matched.length, pageRows.length),
    };
  }

  const { count: total, rows } = await User.findAndCountAll({
    where,
    attributes: USER_PUBLIC_FIELDS,
    include: [{ model: Permission, as: 'permission', required: false }],
    distinct: true,
    order: [['id', 'DESC']],
    limit,
    offset,
  });

  const devicesByUser = await loadDevicesMap(rows.map(r => r.id));

  return {
    data: rows.map(row => formatUser(row, devicesByUser.get(String(row.id)) || [])),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.getUserById = async id => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid user id is required', 400);
  }

  const user = await fetchUser(numericId);
  if (!user) {
    throw new AppError('User not found', 404);
  }
  const devicesByUser = await loadDevicesMap([user.id]);
  return formatUser(user, devicesByUser.get(String(user.id)) || []);
};

exports.createUser = async (body = {}) => {
  const cleanName = String(body.name || '').trim();
  const cleanEmail = normalizeEmail(body.email);
  if (!cleanName) {
    throw new AppError('Name is required', 400);
  }
  if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
    throw new AppError('Valid email is required', 400);
  }

  const rawPassword =
    body.password !== undefined && String(body.password).trim()
      ? String(body.password)
      : DEFAULT_USER_PASSWORD;

  const explicitPerms = extractPermissionUpdates(body, false);
  const hasExplicitPerms = Object.keys(explicitPerms).length > 0;

  return sequelize.transaction(async transaction => {
    await assertEmailAvailable(cleanEmail, null, transaction);
    const roleData = await resolveRoleInfo(body, transaction);
    const password_hash = body.password === undefined && body.password_hash
      ? String(body.password_hash)
      : await bcrypt.hash(rawPassword, 10);

    const created = await User.create(
      {
        name: cleanName,
        email: cleanEmail,
        password_hash,
        role: roleData.role,
        role_id: roleData.role_id,
        is_active: body.is_active !== undefined ? (toBool(body.is_active) ? 1 : 0) : 1,
      },
      { transaction },
    );

    await Permission.create(
      {
        user_id: created.id,
        ...extractPermissionUpdates(hasExplicitPerms ? body : {}, true),
      },
      { transaction },
    );

    const loaded = await fetchUser(created.id, transaction);
    return formatUser(loaded, []);
  });
};

exports.updateUser = async (id, body = {}) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid user id is required', 400);
  }

  const permUpdates = extractPermissionUpdates(body, false);

  return sequelize.transaction(async transaction => {
    const existing = await User.findByPk(numericId, { transaction });
    if (!existing) {
      throw new AppError('User not found', 404);
    }

    const updates = {};
    if (body.name !== undefined) {
      const cleanName = String(body.name).trim();
      if (!cleanName) throw new AppError('Name cannot be empty', 400);
      updates.name = cleanName;
    }
    if (body.email !== undefined) {
      const cleanEmail = normalizeEmail(body.email);
      if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
        throw new AppError('Valid email is required', 400);
      }
      await assertEmailAvailable(cleanEmail, existing.id, transaction);
      updates.email = cleanEmail;
    }
    if (body.password !== undefined && String(body.password).trim() !== '') {
      updates.password_hash = await bcrypt.hash(String(body.password), 10);
    } else if (body.password_hash !== undefined && String(body.password_hash).trim() !== '') {
      updates.password_hash = String(body.password_hash);
    }
    if (body.role_id !== undefined || body.role !== undefined) {
      const roleData = await resolveRoleInfo(
        {
          role: body.role !== undefined ? body.role : existing.role,
          role_id: body.role_id !== undefined ? body.role_id : undefined,
        },
        transaction,
      );
      updates.role = roleData.role;
      updates.role_id = roleData.role_id;
    }
    if (body.is_active !== undefined) {
      updates.is_active = toBool(body.is_active) ? 1 : 0;
    }

    if (Object.keys(updates).length) {
      await existing.update(updates, { transaction });
    }
    if (updates.is_active === 1) {
      await Device.update(
        { device_active: 1 },
        { where: { user_id: String(existing.id) }, transaction },
      );
    }

    if (Object.keys(permUpdates).length) {
      const existingPerm = await Permission.findOne({
        where: { user_id: existing.id },
        transaction,
      });
      if (existingPerm) {
        await existingPerm.update(permUpdates, { transaction });
      } else {
        await Permission.destroy({
          where: { user_id: existing.id, deleted_at: { [Op.ne]: null } },
          force: true,
          paranoid: false,
          transaction,
        });
        await Permission.create(
          { user_id: existing.id, ...extractPermissionUpdates(body, true) },
          { transaction },
        );
      }
    }

    const loaded = await fetchUser(existing.id, transaction);
    const devicesByUser = await loadDevicesMap([existing.id]);
    return formatUser(loaded, devicesByUser.get(String(existing.id)) || []);
  });
};

// Wrap updateUser export to emit socket profile refresh after commit
const _updateUserTx = exports.updateUser;
exports.updateUser = async (id, body = {}) => {
  const updated = await _updateUserTx(id, body);
  if (updated?.id) {
    emitUserProfileRefresh([updated.id]).catch(() => {});
  }
  return updated;
};

exports.deleteUser = async (id, currentUserId) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new AppError('Valid user id is required', 400);
  }
  if (Number(currentUserId) === numericId) {
    throw new AppError('Cannot delete your own account', 400);
  }

  await sequelize.transaction(async transaction => {
    const existing = await User.findByPk(numericId, { transaction });
    if (!existing) {
      throw new AppError('User not found', 404);
    }
    await Permission.destroy({ where: { user_id: existing.id }, transaction });
    await existing.destroy({ transaction });
  });

  return numericId;
};

const parseTargetUserIds = rawIds => {
  if (!Array.isArray(rawIds)) return [];
  return [...new Set(rawIds.map(Number).filter(n => Number.isInteger(n) && n > 0))];
};

exports.deactivateAllUsers = async (currentUserId, body = {}) => {
  const actorId = Number(currentUserId);
  const requestedIds = parseTargetUserIds(body.user_ids).filter(id => id !== actorId);

  const result = await sequelize.transaction(async transaction => {
    const userWhere = requestedIds.length
      ? { id: { [Op.in]: requestedIds } }
      : { id: { [Op.ne]: actorId } };

    const [deactivatedUsers] = await User.update(
      { is_active: 0 },
      { where: userWhere, transaction },
    );

    const deviceWhere = requestedIds.length
      ? { user_id: { [Op.in]: requestedIds.map(String) } }
      : { user_id: { [Op.ne]: String(actorId) } };

    const [deactivatedDevices] = await Device.update(
      { device_active: 0 },
      { where: deviceWhere, transaction },
    );

    const systemOff = await SystemSetting.setSystemOff(0, actorId, transaction);

    return {
      deactivated_users: deactivatedUsers,
      deactivated_devices: deactivatedDevices,
      system_off: systemOff,
      excluded_admin_id: actorId,
    };
  });

  emitUserProfileRefresh(requestedIds.length ? requestedIds : 'ALL').catch(() => {});
  return result;
};

exports.activateAllUsers = async (body = {}, currentUserId = null) => {
  const requestedIds = parseTargetUserIds(body.user_ids);

  const result = await sequelize.transaction(async transaction => {
    const userWhere = requestedIds.length ? { id: { [Op.in]: requestedIds } } : {};
    const [activatedUsers] = await User.update(
      { is_active: 1 },
      { where: userWhere, transaction },
    );

    const deviceWhere = requestedIds.length
      ? { user_id: { [Op.in]: requestedIds.map(String) } }
      : {};
    const [activatedDevices] = await Device.update(
      { device_active: 1 },
      { where: deviceWhere, transaction },
    );

    const systemOff = await SystemSetting.setSystemOff(1, currentUserId ? Number(currentUserId) : null, transaction);

    return {
      activated_users: activatedUsers,
      activated_devices: activatedDevices,
      system_off: systemOff,
    };
  });

  emitUserProfileRefresh(requestedIds.length ? requestedIds : 'ALL').catch(() => {});
  return result;
};
