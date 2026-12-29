const crypto = require('crypto');
const { env } = require('../config/env');

const DET_PREFIX = 'enc:d1:';
const RND_PREFIX = 'enc:r1:';
const ENC_PATTERN = /^enc:(?:d1|r1):([A-Za-z0-9_-]+):([A-Za-z0-9_-]+):([A-Za-z0-9_-]*)$/;

let cachedKey = null;
let cachedRawSource = null;

/**
 * Derive a 32-byte AES-256 key from ENCRYPTION_KEY (with dev fallback to JWT_SECRET).
 */
const getEncryptionKey = () => {
  const source = env.encryption.key || env.jwt.secret || 'dev-insecure-secret';
  if (cachedKey && cachedRawSource === source) {
    return cachedKey;
  }
  if (/^[0-9a-fA-F]{64}$/.test(source)) {
    cachedKey = Buffer.from(source, 'hex');
  } else {
    cachedKey = crypto.createHash('sha256').update(String(source), 'utf8').digest();
  }
  cachedRawSource = source;
  return cachedKey;
};

const isEncrypted = value => typeof value === 'string' && ENC_PATTERN.test(value);

const normalizeForEncrypt = (value, { isJson = false, caseInsensitive = false } = {}) => {
  if (value === null || value === undefined) return null;
  if (isEncrypted(value)) return value;
  if (isJson) {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  const str = String(value);
  return caseInsensitive ? str.trim().toLowerCase() : str;
};

const seal = (plaintext, iv, prefix) => {
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${prefix}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
};

/**
 * Encrypt value deterministically (same input => same ciphertext) for exact-match SQL lookups.
 */
const encryptDeterministic = (value, opts = {}) => {
  if (value === null || value === undefined) return value;
  if (isEncrypted(value)) return value;
  const plain = normalizeForEncrypt(value, opts);
  if (plain === null) return null;
  const key = getEncryptionKey();
  const iv = crypto
    .createHmac('sha256', key)
    .update(`d1:${plain}`, 'utf8')
    .digest()
    .subarray(0, 12);
  return seal(plain, iv, DET_PREFIX);
};

/**
 * Encrypt value with a fresh random 96-bit IV (maximum semantic security).
 */
const encryptRandom = (value, opts = {}) => {
  if (value === null || value === undefined) return value;
  if (isEncrypted(value)) return value;
  const plain = normalizeForEncrypt(value, opts);
  if (plain === null) return null;
  const iv = crypto.randomBytes(12);
  return seal(plain, iv, RND_PREFIX);
};

/**
 * Decrypt `enc:d1:` / `enc:r1:` ciphertext, returning legacy plaintext untouched.
 */
const decryptValue = (value, { isJson = false } = {}) => {
  if (value === null || value === undefined) return value;

  if (typeof value !== 'string') {
    return value;
  }

  const match = ENC_PATTERN.exec(value);
  if (!match) {
    if (isJson) {
      try {
        return JSON.parse(value);
      } catch (_err) {
        return value;
      }
    }
    return value;
  }

  try {
    const [, ivB64, tagB64, dataB64] = match;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    if (isJson) {
      try {
        return JSON.parse(plain);
      } catch (_err) {
        return plain;
      }
    }
    return plain;
  } catch (err) {
    return value;
  }
};

/**
 * Build an array of plain + deterministic ciphertext candidates for SQL `Op.in` exact lookups,
 * matching both legacy unencrypted rows and newly encrypted rows.
 */
const exactMatchCandidates = (value, { caseInsensitive = false, uppercase = false } = {}) => {
  if (value === null || value === undefined) return [];
  const raw = String(value).trim();
  if (!raw) return [];

  const variants = new Set([raw]);
  if (caseInsensitive) {
    variants.add(raw.toLowerCase());
  }
  if (uppercase) {
    variants.add(raw.toUpperCase());
  }

  const out = [];
  for (const v of variants) {
    out.push(v);
    out.push(encryptDeterministic(v));
  }
  return [...new Set(out)];
};

/**
 * Format an escaped SQL `IN (...)` list matching both plaintext and encrypted candidates.
 */
const exactMatchSqlList = (value, escapeFn, opts = {}) =>
  exactMatchCandidates(value, opts)
    .map(v => escapeFn(v))
    .join(', ');

module.exports = {
  isEncrypted,
  encryptDeterministic,
  encryptRandom,
  decryptValue,
  exactMatchCandidates,
  exactMatchSqlList,
};
