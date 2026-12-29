const fs = require('fs');
const path = require('path');
const { Sequelize, DataTypes, Op } = require('sequelize');
const sequelize = require('../config/db');
const { getCurrentUserId } = require('../utils/requestContext');
const { ENCRYPTED_MODEL_FIELDS } = require('../config/encryptedFields');
const {
  isEncrypted,
  encryptDeterministic,
  encryptRandom,
  decryptValue,
} = require('../utils/encryption');

const encryptFieldValue = (mode, value) => {
  if (value === null || value === undefined || isEncrypted(value)) {
    return value;
  }
  switch (mode) {
    case 'deterministic':
      return encryptDeterministic(value);
    case 'deterministic_ci':
      return encryptDeterministic(value, { caseInsensitive: true });
    case 'deterministic_upper':
      return encryptDeterministic(String(value).trim().toUpperCase());
    case 'json':
      return encryptRandom(value, { isJson: true });
    case 'random':
    default:
      return encryptRandom(value);
  }
};

const encryptInstanceFields = (instance, { onlyChanged = false } = {}) => {
  const fieldMap = ENCRYPTED_MODEL_FIELDS[instance?.constructor?.name];
  if (!fieldMap) return;

  for (const [field, mode] of Object.entries(fieldMap)) {
    if (onlyChanged && !instance.changed(field)) continue;
    const val = instance.dataValues?.[field];
    if (val === null || val === undefined || isEncrypted(val)) continue;
    instance.setDataValue(field, encryptFieldValue(mode, val));
  }
};

const encryptPlainMap = (modelName, obj) => {
  const fieldMap = ENCRYPTED_MODEL_FIELDS[modelName];
  if (!fieldMap || !obj || typeof obj !== 'object') return;

  for (const [field, mode] of Object.entries(fieldMap)) {
    if (!Object.prototype.hasOwnProperty.call(obj, field)) continue;
    const val = obj[field];
    if (val === null || val === undefined || isEncrypted(val)) continue;
    obj[field] = encryptFieldValue(mode, val);
  }
};

const decryptNode = (node, visited = new WeakSet()) => {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) {
      decryptNode(item, visited);
    }
    return;
  }
  if (visited.has(node)) return;
  visited.add(node);

  // Sequelize Model instance
  if (node.dataValues && typeof node.constructor === 'function' && node.constructor.name !== 'Object') {
    const fieldMap = ENCRYPTED_MODEL_FIELDS[node.constructor.name] || {};
    for (const [field, val] of Object.entries(node.dataValues)) {
      if (val === null || val === undefined) continue;
      const mode = fieldMap[field];
      const isJson = mode === 'json' || field === 'emergency_contacts';
      if (mode || isJson || isEncrypted(val)) {
        const decrypted = decryptValue(val, { isJson });
        node.dataValues[field] = decrypted;
        if (node._previousDataValues && Object.prototype.hasOwnProperty.call(node._previousDataValues, field)) {
          node._previousDataValues[field] = decrypted;
        }
      }
    }

    const assocKeys = Object.keys(node.constructor.associations || {});
    for (const assoc of assocKeys) {
      if (node[assoc]) {
        decryptNode(node[assoc], visited);
      }
    }
    return;
  }

  // Plain object (e.g. `{ raw: true }` or `{ raw: true, nest: true }`)
  for (const [key, val] of Object.entries(node)) {
    if (val === null || val === undefined) continue;
    const leafKey = key.includes('.') ? key.split('.').pop() : key;
    const isJsonCol = leafKey === 'emergency_contacts';
    if (typeof val === 'string' && (isEncrypted(val) || isJsonCol)) {
      node[key] = decryptValue(val, { isJson: isJsonCol });
    } else if (typeof val === 'object' && !(val instanceof Date) && !Buffer.isBuffer(val)) {
      decryptNode(val, visited);
    }
  }
};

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

sequelize.addHook('beforeValidate', instance => {
  encryptInstanceFields(instance, { onlyChanged: !instance?.isNewRecord });
});

sequelize.addHook('beforeCreate', instance => {
  applyCreateAudit(instance);
  encryptInstanceFields(instance, { onlyChanged: false });
});

sequelize.addHook('afterCreate', instance => {
  decryptNode(instance);
});

sequelize.addHook('beforeBulkCreate', instances => {
  if (Array.isArray(instances)) {
    instances.forEach(instance => {
      applyCreateAudit(instance);
      encryptInstanceFields(instance, { onlyChanged: false });
    });
  }
});

sequelize.addHook('afterBulkCreate', instances => {
  decryptNode(instances);
});

sequelize.addHook('beforeUpdate', instance => {
  const actorId = getCurrentUserId();
  if (actorId) {
    const attrs = instance?.constructor?.rawAttributes;
    if (attrs?.update_by && !instance.changed('update_by')) {
      instance.setDataValue('update_by', actorId);
    }
  }
  encryptInstanceFields(instance, { onlyChanged: true });
});

sequelize.addHook('afterUpdate', instance => {
  decryptNode(instance);
});

sequelize.addHook('beforeBulkUpdate', options => {
  const actorId = getCurrentUserId();
  const attrs = options?.model?.rawAttributes;
  if (actorId && attrs?.update_by) {
    if (!options.attributes) options.attributes = {};
    if (options.attributes.update_by === undefined) {
      options.attributes.update_by = actorId;
      if (Array.isArray(options.fields) && !options.fields.includes('update_by')) {
        options.fields.push('update_by');
      }
    }
  }
  if (options?.attributes && options?.model?.name) {
    encryptPlainMap(options.model.name, options.attributes);
  }
});

sequelize.addHook('beforeUpsert', (values, options) => {
  const actorId = getCurrentUserId();
  if (actorId && values && typeof values === 'object') {
    const attrs = options?.model?.rawAttributes;
    if (attrs?.created_by && values.created_by === undefined) {
      values.created_by = actorId;
    }
    if (attrs?.update_by && values.update_by === undefined) {
      values.update_by = actorId;
    }
  }
  if (values && options?.model?.name) {
    encryptPlainMap(options.model.name, values);
  }
});

sequelize.addHook('afterUpsert', res => {
  if (Array.isArray(res)) {
    decryptNode(res[0]);
  } else {
    decryptNode(res);
  }
});

sequelize.addHook('afterFind', result => {
  decryptNode(result);
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;
db.Op = Op;

module.exports = db;
