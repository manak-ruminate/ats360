const multer = require('multer');
const { env } = require('../config/env');

/**
 * 404 handler for unmatched API routes.
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
};

/**
 * Resolve HTTP status code and user-safe message from known error types.
 */
const normalizeError = err => {
  if (err instanceof multer.MulterError) {
    return { status: 400, message: err.message };
  }
  if (err.name === 'SequelizeValidationError') {
    return { status: 400, message: err.errors?.[0]?.message || 'Validation error' };
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    return { status: 409, message: err.errors?.[0]?.message || 'Duplicate record' };
  }
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return { status: 400, message: 'Invalid reference to related record' };
  }
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return { status: 401, message: 'Unauthorized: Invalid or expired token' };
  }

  const status = err.statusCode || err.status || 500;
  const message = status >= 500 && env.isProduction
    ? 'Internal Server Error'
    : (err.message || 'Internal Server Error');

  return { status, message };
};

/**
 * Centralized Express error-handling middleware.
 */
const errorHandler = (err, req, res, next) => {
  if (err.message === 'Request aborted' || err.message === 'Request closed' || err.code === 'ECONNRESET') {
    console.warn(`[${req.method} ${req.originalUrl}] Client aborted request before upload completed`);
    if (!res.headersSent && !res.writableEnded && !res.destroyed) {
      res.status(499).end();
    }
    return;
  }
  if (!err.isOperational) {
    console.error(err.stack || err.message);
  }
  if (res.headersSent || res.writableEnded || res.destroyed) {
    return;
  }
  const { status, message } = normalizeError(err);
  res.status(status).json({
    success: false,
    message,
  });
};

module.exports = { notFoundHandler, errorHandler };
