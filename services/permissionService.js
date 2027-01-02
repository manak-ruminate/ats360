const AppError = require('../errors/AppError');
const { toBool } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { emitUserProfileRefresh } = require('../config/socket');
const { Permission, User, Op, Sequelize } = require('../models');

const PERMISSION_FIELDS = Permission.PERMISSION_FIELDS;

const extractPermissionUpdates = (body = {}, includeMissingAsZero = false) => {
  const nested =
    (body?.permissions && typeof body.permissions === 'object' ? body.permissions : null) ||
    (body?.permission && typeof body.permission === 'object' ? body.permission : null) ||
    {};
  const source = { ...body, ...nested };
  if (source.assign_candidate_interview === undefined && source.assign_cannndidate_interview !== undefined) {
    source.assign_candidate_interview = source.assign_cannndidate_interview;
  }

  const out = {};
  PERMISSION_FIELDS.forEach(field => {
    if (source[field] !== undefined) {
      out[field] = toBool(source[field]) ? 1 : 0;
    } else if (includeMissingAsZero) {
      out[field] = 0;
    }
  });
  return out;
};
exports.extractPermissionUpdates = extractPermissionUpdates;

const fetchOneByUserId = async userId => Permission.findOne({
  where: { user_id: Number(userId) },
  attributes: {
    include: [
      [Sequelize.col('user.name'), 'user_name'],
      [Sequelize.col('user.email'), 'user_email'],
      [Sequelize.col('user.role'), 'user_role'],
    ],
  },
  include: [{ model: User, as: 'user', attributes: [], required: true }],
  raw: true,
});

const pickPermissionFlags = record => {
  const out = {};
  PERMISSION_FIELDS.forEach(field => {
    out[field] = record?.[field] ? 1 : 0;
  });
  return out;
};
exports.pickPermissionFlags = pickPermissionFlags;

exports.listPermissions = async (query = {}) => {
  const { page, limit, offset, search } = parsePagination(query);
  const where = {};
  if (query.user_id !== undefined && query.user_id !== '') {
    where.id = Number(query.user_id);
  }
  if (query.role_id !== undefined && query.role_id !== '') {
    where.role_id = Number(query.role_id);
  }
  if (search) {
    const allRows = await User.findAll({
      where,
      attributes: ['id', 'name', 'email', 'role', 'role_id'],
      include: [{ model: Permission, as: 'permission', required: false }],
      order: [['id', 'ASC']],
    });
    const mapped = allRows.map(u => {
      const plain = u.get({ plain: true });
      return {
        user_id: plain.id,
        id: plain.id,
        name: plain.name,
        email: plain.email,
        role: plain.role,
        role_id: plain.role_id,
        permission_id: plain.permission?.id || null,
        permissions: pickPermissionFlags(plain.permission),
      };
    });
    const matched = filterBySearch(mapped, search, ['name', 'email', 'role']);
    const data = matched.slice(offset, offset + limit);
    return {
      data,
      pagination: buildPaginationMeta(page, limit, matched.length, data.length),
    };
  }

  const { count: total, rows } = await User.findAndCountAll({
    where,
    attributes: ['id', 'name', 'email', 'role', 'role_id'],
    include: [{ model: Permission, as: 'permission', required: false }],
    distinct: true,
    order: [['id', 'ASC']],
    limit,
    offset,
  });

  const data = rows.map(u => {
    const plain = u.get({ plain: true });
    return {
      user_id: plain.id,
      id: plain.id,
      name: plain.name,
      email: plain.email,
      role: plain.role,
      role_id: plain.role_id,
      permission_id: plain.permission?.id || null,
      permissions: pickPermissionFlags(plain.permission),
    };
  });

  return {
    data,
    pagination: buildPaginationMeta(page, limit, total, data.length),
  };
};

exports.getPermissionByUser = async userId => {
  const numericUserId = Number(userId);
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    throw new AppError('Valid user_id is required', 400);
  }

  const user = await User.findByPk(numericUserId, {
    attributes: ['id', 'name', 'email', 'role'],
    raw: true,
  });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const existing = await fetchOneByUserId(numericUserId);
  if (existing) return existing;

  return {
    id: null,
    user_id: user.id,
    user_name: user.name,
    user_email: user.email,
    user_role: user.role,
    ...extractPermissionUpdates({}, true),
  };
};

exports.getAppPermissions = async userId => {
  const record = await exports.getPermissionByUser(userId);
  const permissions = {};
  PERMISSION_FIELDS.forEach(field => {
    permissions[field] = Boolean(record[field]);
  });

  return {
    user_id: record.user_id,
    user_name: record.user_name,
    user_email: record.user_email,
    user_role: record.user_role,
    permissions,
    modules: {
      candidate: {
        add: permissions.candidate_add,
        view: permissions.candidate_view,
        edit: permissions.candidate_edit,
        master_deploy_checkbox: permissions.candidate_master_deploy_checkbox,
      },
      interview: {
        view: permissions.interview_view,
        edit: permissions.interview_edit,
        add: permissions.interview_add,
        delete: permissions.interview_delete,
        assign_candidate: permissions.assign_candidate_interview,
        update_status: permissions.interview_update_status,
      },
      company: {
        view: permissions.company_view,
        edit: permissions.company_edit,
        add: permissions.company_add,
        delete: permissions.company_delete,
      },
      agents: {
        view: permissions.agents_view,
        edit: permissions.agents_edit,
        add: permissions.agents_add,
        delete: permissions.agents_delete,
      },
    },
  };
};

exports.upsertPermission = async (userId, body = {}) => {
  const numericUserId = Number(userId);
  const user = await User.findByPk(numericUserId, { attributes: ['id'], raw: true });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const existing = await Permission.findOne({ where: { user_id: numericUserId } });
  if (existing) {
    const updates = extractPermissionUpdates(body, false);
    if (!Object.keys(updates).length) {
      throw new AppError('Provide at least one permission field to update', 400);
    }
    await existing.update(updates);
    const resPerm = await fetchOneByUserId(numericUserId);
    emitUserProfileRefresh([numericUserId]).catch(() => {});
    return resPerm;
  }

  await Permission.destroy({
    where: { user_id: numericUserId, deleted_at: { [Op.ne]: null } },
    force: true,
    paranoid: false,
  });

  const payload = {
    user_id: numericUserId,
    ...extractPermissionUpdates(body, true),
  };
  await Permission.create(payload);
  const resPerm = await fetchOneByUserId(numericUserId);
  emitUserProfileRefresh([numericUserId]).catch(() => {});
  return resPerm;
};

exports.deletePermission = async userId => {
  const numericUserId = Number(userId);
  const found = await Permission.findOne({ where: { user_id: numericUserId } });
  if (!found) {
    throw new AppError('Permission record not found', 404);
  }
  await found.destroy();
  emitUserProfileRefresh([numericUserId]).catch(() => {});
  return numericUserId;
};
