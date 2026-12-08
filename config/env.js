require('dotenv').config();

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: toInt(process.env.PORT, 5000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: toInt(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || undefined,
    name: process.env.DB_NAME || 'candidate360',
  },
  jwt: {
    get secret() {
      return process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-insecure-secret');
    },
    get expiresIn() {
      return process.env.JWT_EXPIRES_IN || '7d';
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
};

module.exports = { env, validateEnv };
