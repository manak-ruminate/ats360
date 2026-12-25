const { Permission } = require('../models');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.validateCreateUser = req => {
  const { name, email, role_id } = req.body || {};
  if (!name || !String(name).trim()) {
    return 'Name is required';
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
    return 'Valid email is required';
  }
  if (role_id !== undefined && role_id !== null && role_id !== '') {
    const rid = Number(role_id);
    if (!Number.isInteger(rid) || rid <= 0) {
      return 'Valid role_id is required';
    }
  }
  return null;
};

exports.validateUpdateUser = req => {
  const targetId = req.params?.id ?? req.body?.id ?? req.body?.user_id ?? req.query?.id;
  if (!Number.isInteger(Number(targetId)) || Number(targetId) <= 0) {
    return 'Valid user id is required';
  }

  const { name, email, password, password_hash, role, role_id, is_active, permission, permissions } = req.body || {};
  if (email !== undefined && String(email).trim()) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      return 'Valid email is required';
    }
  }
  if (role_id !== undefined && role_id !== null && role_id !== '') {
    const rid = Number(role_id);
    if (!Number.isInteger(rid) || rid <= 0) {
      return 'Valid role_id is required';
    }
  }
  const hasPermField = Permission.PERMISSION_FIELDS.some(f => req.body?.[f] !== undefined);
  const hasAny =
    name !== undefined ||
    email !== undefined ||
    (password !== undefined && String(password).trim() !== '') ||
    (password_hash !== undefined && String(password_hash).trim() !== '') ||
    role !== undefined ||
    role_id !== undefined ||
    is_active !== undefined ||
    permission !== undefined ||
    permissions !== undefined ||
    hasPermField;
  if (!hasAny) {
    return 'Provide at least one field to update';
  }
  return null;
};
