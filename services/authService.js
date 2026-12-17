const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AppError = require('../errors/AppError');
const { env } = require('../config/env');
const { User, Role, Permission, Agent, Company } = require('../models');

/**
 * Authenticate a user by email and password and issue a signed JWT.
 */
exports.login = async ({ email, password }) => {
  const user = await User.findOne({
    where: { email: email.trim().toLowerCase() },
    attributes: ['id', 'name', 'email', 'password_hash', 'role', 'role_id'],
    include: [
      { model: Permission, as: 'permission', required: false },
    ],
  });
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, role_id: user.role_id },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn },
  );

  const permissions = user.permission ? user.permission.get({ plain: true }) : null;

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      role_id: user.role_id,
      permissions,
    },
  };
};

/**
 * Fetch the currently logged-in user's profile, linked agent/company details, and permissions.
 */
exports.getAppProfile = async userId => {
  const user = await User.findByPk(userId, {
    attributes: ['id', 'name', 'email', 'role', 'role_id', 'created_at', 'updated_at'],
    include: [
      { model: Role, as: 'roleInfo', attributes: ['id', 'name'], required: false },
      { model: Permission, as: 'permission', required: false },
    ],
  });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const plain = user.get({ plain: true });
  const roleName = String(plain.role || plain.roleInfo?.name || '').toLowerCase();
  const isAgent = roleName === 'agent' || Number(plain.role_id) === 3;
  const isCompany = roleName === 'company' || Number(plain.role_id) === 2;

  const [agent, company] = await Promise.all([
    isAgent
      ? Agent.findOne({
          where: { user_id: plain.id },
          attributes: ['id', 'user_id', 'name', 'phone', 'channel_type', 'photo_url', 'created_at', 'updated_at'],
          raw: true,
        })
      : null,
    isCompany
      ? Company.findOne({
          where: { user_id: plain.id, is_active: 1 },
          attributes: ['id', 'user_id', 'name', 'code', 'country', 'is_active', 'created_at', 'updated_at'],
          raw: true,
        })
      : null,
  ]);

  const permissions = {};
  Permission.PERMISSION_FIELDS.forEach(field => {
    permissions[field] = plain.permission?.[field] ? 1 : 0;
  });

  return {
    id: plain.id,
    name: plain.name,
    email: plain.email,
    role: plain.role,
    role_id: plain.role_id,
    role_name: plain.roleInfo?.name || plain.role,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    agent,
    company,
    permissions,
  };
};
