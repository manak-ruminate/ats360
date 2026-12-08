const { OPTION_TYPES } = require('../utils/constants');

exports.validateCreateOption = req => {
  const type = String(req.body?.type || '').toUpperCase();
  const name = String(req.body?.name || '').trim();
  if (!OPTION_TYPES.includes(type) || !name) {
    return 'Valid type and name are required';
  }
  req.body.type = type;
  req.body.name = name;
  return null;
};
