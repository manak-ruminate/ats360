const AppError = require('../errors/AppError');

/**
 * Normalize blank values to null while trimming non-empty strings.
 */
const nz = v => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

/**
 * Parse a value into a finite number or fallback.
 */
const toNumber = (v, fallback = 0) => {
  const num = Number(v);
  return Number.isFinite(num) ? num : fallback;
};

/**
 * Parse common boolean representations (true, 'true', 1, '1').
 */
const toBool = v => v === true || v === 'true' || v === 1 || v === '1';

/**
 * Convert MySQL DATETIME / DATE strings or Date instances into ISO-8601 UTC strings.
 */
const toIsoTimestamp = val => {
  if (!val) return val;
  if (val instanceof Date) return val.toISOString();
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    return new Date(`${s.replace(' ', 'T')}Z`).toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return `${s}T00:00:00.000Z`;
  }
  return s;
};

/**
 * Resolve a positive integer resource ID from route params, body payload, or query string.
 */
const resolveRequestId = (req, keys = ['id'], label = 'id') => {
  for (const key of keys) {
    const val = req.params?.[key] ?? req.body?.[key] ?? req.query?.[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      const num = Number(val);
      if (!Number.isInteger(num) || num <= 0) {
        throw new AppError(`Valid ${label} is required`, 400);
      }
      return num;
    }
  }
  throw new AppError(`Valid ${label} is required`, 400);
};

module.exports = { nz, toNumber, toBool, toIsoTimestamp, resolveRequestId };
