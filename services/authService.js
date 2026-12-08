const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AppError = require('../errors/AppError');
const { env } = require('../config/env');
const { User } = require('../models');

/**
 * Authenticate a user by email and password and issue a signed JWT.
 */
exports.login = async ({ email, password }) => {
  const user = await User.findOne({
    where: { email: email.trim().toLowerCase() },
    attributes: ['id', 'name', 'email', 'password_hash', 'role'],
  });
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn },
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};
