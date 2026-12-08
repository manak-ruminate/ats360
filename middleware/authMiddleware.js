const jwt = require('jsonwebtoken');
const AppError = require('../errors/AppError');
const { env } = require('../config/env');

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
    return next();
  } catch (error) {
    return next(new AppError('Unauthorized: Invalid or expired token', 401));
  }
};

module.exports = { protect };
