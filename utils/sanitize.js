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

module.exports = { nz, toNumber, toBool, toIsoTimestamp };
