require('dotenv').config();

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const env = {
  nodeEnv: process.env.NODE_ENV || null,
  isProduction: process.env.NODE_ENV === 'production',
  port: toInt(process.env.PORT, null),
  corsOrigin: process.env.CORS_ORIGIN || null,
  db: {
    host: process.env.DB_HOST || null,
    port: toInt(process.env.DB_PORT, null),
    user: process.env.DB_USER || null,
    password: process.env.DB_PASSWORD || null,
    name: process.env.DB_NAME || null,
  },
  jwt: {
    get secret() {
      return process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-insecure-secret');
    },
    get expiresIn() {
      return process.env.JWT_EXPIRES_IN || '7d';
    },
  },
  encryption: {
    get key() {
      return process.env.ENCRYPTION_KEY || '';
    },
  },
  upload: {
    maxFileSizeMb: toInt(process.env.MAX_UPLOAD_MB, 50),
  },
};

const validateEnv = () => {
  if (env.isProduction && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  if (env.isProduction && !process.env.ENCRYPTION_KEY) {
    throw new Error('ENCRYPTION_KEY environment variable must be set in production');
  }
};

module.exports = { env, validateEnv };
