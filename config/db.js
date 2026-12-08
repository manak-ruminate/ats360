const { Sequelize } = require('sequelize');
const { env } = require('./env');
const dbConfig = require('./database');

const cfg = dbConfig[env.nodeEnv] || dbConfig.development;

const sequelize = new Sequelize(cfg.database, cfg.username, cfg.password, {
  host: cfg.host,
  port: cfg.port,
  dialect: cfg.dialect,
  dialectOptions: cfg.dialectOptions,
  logging: cfg.logging,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

module.exports = sequelize;
