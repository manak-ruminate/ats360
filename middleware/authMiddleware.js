const jwt = require('jsonwebtoken');
const AppError = require('../errors/AppError');
const { env } = require('../config/env');
const { runWithUser } = require('../utils/requestContext');
const { User } = require('../models');

/**
 * Verify JWT bearer token and attach decoded user payload to req.user.
 */
const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Unauthorized: No token provided', 401));
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, env.jwt.secret);
    return runWithUser(req.user?.id, next);
  } catch (error) {
    return next(new AppError('Unauthorized: Invalid or expired token', 401));
  }
};

/**
 * Restrict route access to admin users.
 */
const requireAdmin = async (req, res, next) => {
  try {
    let role = req.user?.role;
    let roleId = req.user?.role_id;
    if (!role && !roleId && req.user?.id) {
      const user = await User.findByPk(req.user.id, { attributes: ['role', 'role_id'], raw: true });
      role = user?.role;
      roleId = user?.role_id;
    }
    const isAdmin = String(role || '').toLowerCase() === 'admin' || Number(roleId) === 1;
    if (!isAdmin) {
      return next(new AppError('Forbidden: Admin access required', 403));
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { protect, requireAdmin };
