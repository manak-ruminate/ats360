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

module.exports = { nz, toNumber, toBool };
