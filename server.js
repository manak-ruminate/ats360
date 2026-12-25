const http = require('http');
const mysql = require('mysql2/promise');
const app = require('./app');
const { env, validateEnv } = require('./config/env');
const { runPendingMigrations } = require('./config/runMigrations');
const { initSocket } = require('./config/socket');
const { getNotifications, sendSocketNotification } = require('./services/notificationService');
const { getAppProfile } = require('./services/authService');
const { sequelize, Sequelize } = require('./models');

const ensureDatabase = async () => {
  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
  });
  try {
    const dbName = conn.escapeId(env.db.name);
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await conn.end();
  }
};

const start = async () => {
  validateEnv();
  await ensureDatabase();
  await sequelize.authenticate();
  await runPendingMigrations(sequelize, Sequelize);
  console.log(`MySQL connected via Sequelize (${env.db.name})`);

  const server = http.createServer(app);
  initSocket(server, {
    getNotifications,
    getUserProfile: getAppProfile,
    sendNotification: sendSocketNotification,
  });

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`Candidate360 API running on http://localhost:${env.port} [${env.nodeEnv}] (Socket.IO enabled)`);
  });
  server.requestTimeout = 10 * 60 * 1000;
  server.keepAliveTimeout = 65 * 1000;
  server.headersTimeout = 66 * 1000;

  const shutdown = signal => {
    console.log(`${signal} received, shutting down gracefully...`);
    server.close(async () => {
      try {
        await sequelize.close();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

process.on('unhandledRejection', err => {
  console.error('Unhandled Promise Rejection:', err);
});

start().catch(error => {
  console.error('Failed to start server:', error.message);
  process.exit(1);
});
