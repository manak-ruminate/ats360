const bcrypt = require('bcryptjs');
const AppError = require('../errors/AppError');
const { exactMatchCandidates } = require('../utils/encryption');
const { User, Permission, Op } = require('../models');

const normalizeEmail = raw => String(raw || '').trim().toLowerCase();
exports.normalizeEmail = normalizeEmail;

exports.resolveUserContext = async userOrId => {
  if (userOrId && typeof userOrId === 'object') {
    const userId = Number(userOrId.id);
    const isAdmin =
      String(userOrId.role || '').toLowerCase() === 'admin' || Number(userOrId.role_id) === 1;
    return {
      userId,
      isAdmin,
      role: userOrId.role || null,
      roleId: userOrId.role_id ? Number(userOrId.role_id) : null,
    };
  }
  const userId = Number(userOrId);
  const user = userId
    ? await User.findByPk(userId, { attributes: ['id', 'role', 'role_id'], raw: true })
    : null;
  const isAdmin =
    String(user?.role || '').toLowerCase() === 'admin' || Number(user?.role_id) === 1;
  return {
    userId,
    isAdmin,
    role: user?.role || null,
    roleId: user?.role_id ? Number(user.role_id) : null,
  };
};

const assertEmailAvailable = async (email, excludeUserId = null, transaction = null) => {
  const where = { email: { [Op.in]: exactMatchCandidates(email, { caseInsensitive: true }) } };
  if (excludeUserId) {
    where.id = { [Op.ne]: excludeUserId };
  }
  const existing = await User.findOne({ where, attributes: ['id'], paranoid: false, transaction });
  if (existing) {
    throw new AppError('Email is already registered', 409);
  }
};
exports.assertEmailAvailable = assertEmailAvailable;

const DEFAULT_USER_PASSWORD = '123456';
exports.DEFAULT_USER_PASSWORD = DEFAULT_USER_PASSWORD;

exports.createLinkedUser = async (transaction, { name, email, password, role, roleId, defaultPermissions = {} }) => {
  const cleanEmail = normalizeEmail(email);
  const cleanPassword =
    password !== undefined && String(password).trim() ? String(password) : DEFAULT_USER_PASSWORD;
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Valid email is required', 400);
  }

  await assertEmailAvailable(cleanEmail, null, transaction);
  const password_hash = await bcrypt.hash(cleanPassword, 10);

  const user = await User.create(
    {
      name: name.trim(),
      email: cleanEmail,
      password_hash,
      role,
      role_id: roleId,
    },
    { transaction },
  );

  await Permission.create(
    {
      user_id: user.id,
      ...defaultPermissions,
    },
    { transaction },
  );

  return user;
};

exports.updateLinkedUser = async (
  transaction,
  currentUserId,
  { name, email, password, role, roleId, defaultPermissions = {} },
) => {
  const user = currentUserId ? await User.findByPk(currentUserId, { transaction }) : null;
  if (!user || String(user.role || '').toLowerCase() !== String(role || '').toLowerCase()) {
    if (email !== undefined && String(email).trim()) {
      return exports.createLinkedUser(transaction, { name, email, password, role, roleId, defaultPermissions });
    }
    return null;
  }

  const updates = {};
  if (name !== undefined && String(name).trim()) {
    updates.name = String(name).trim();
  }
  if (email !== undefined && String(email).trim()) {
    const cleanEmail = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new AppError('Valid email is required', 400);
    }
    await assertEmailAvailable(cleanEmail, user.id, transaction);
    updates.email = cleanEmail;
  }
  if (password !== undefined && String(password).trim()) {
    updates.password_hash = await bcrypt.hash(String(password), 10);
  }

  if (Object.keys(updates).length) {
    await user.update(updates, { transaction });
  }
  return user;
};

exports.deleteLinkedUser = async (transaction, targetUserId, expectedRole = null) => {
  if (!targetUserId) return;
  const user = await User.findByPk(targetUserId, { attributes: ['id', 'role'], transaction });
  if (!user) return;
  if (expectedRole && String(user.role || '').toLowerCase() !== String(expectedRole).toLowerCase()) {
    return;
  }
  await Permission.destroy({ where: { user_id: user.id }, transaction });
  await User.destroy({ where: { id: user.id }, transaction });
};
