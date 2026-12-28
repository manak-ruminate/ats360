const fs = require('fs');
const path = require('path');
const { Sequelize, DataTypes, Op } = require('sequelize');
const sequelize = require('../config/db');
const { getCurrentUserId } = require('../utils/requestContext');

const db = {};

fs.readdirSync(__dirname)
  .filter(file => file !== 'index.js' && file.endsWith('.js'))
  .forEach(file => {
    const model = require(path.join(__dirname, file))(sequelize, DataTypes);
    db[model.name] = model;
  });

Object.keys(db).forEach(modelName => {
  if (typeof db[modelName].associate === 'function') {
    db[modelName].associate(db);
  }
});

const applyCreateAudit = instance => {
  const actorId = getCurrentUserId();
  if (!actorId) return;
  const attrs = instance?.constructor?.rawAttributes;
  if (!attrs) return;
  if (attrs.created_by && instance.getDataValue('created_by') == null) {
    instance.setDataValue('created_by', actorId);
  }
  if (attrs.update_by && instance.getDataValue('update_by') == null) {
    instance.setDataValue('update_by', actorId);
  }
};

sequelize.addHook('beforeCreate', instance => {
  applyCreateAudit(instance);
});

sequelize.addHook('beforeBulkCreate', instances => {
  if (Array.isArray(instances)) {
    instances.forEach(applyCreateAudit);
  }
});

sequelize.addHook('beforeUpdate', instance => {
  const actorId = getCurrentUserId();
  if (!actorId) return;
  const attrs = instance?.constructor?.rawAttributes;
  if (attrs?.update_by && !instance.changed('update_by')) {
    instance.setDataValue('update_by', actorId);
  }
});

sequelize.addHook('beforeBulkUpdate', options => {
  const actorId = getCurrentUserId();
  if (!actorId) return;
  const attrs = options?.model?.rawAttributes;
  if (!attrs?.update_by) return;
  if (!options.attributes) options.attributes = {};
  if (options.attributes.update_by === undefined) {
    options.attributes.update_by = actorId;
    if (Array.isArray(options.fields) && !options.fields.includes('update_by')) {
      options.fields.push('update_by');
    }
  }
});

sequelize.addHook('beforeUpsert', (values, options) => {
  const actorId = getCurrentUserId();
  if (!actorId || !values || typeof values !== 'object') return;
  const attrs = options?.model?.rawAttributes;
  if (attrs?.created_by && values.created_by === undefined) {
    values.created_by = actorId;
  }
  if (attrs?.update_by && values.update_by === undefined) {
    values.update_by = actorId;
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;
db.Op = Op;

module.exports = db;
