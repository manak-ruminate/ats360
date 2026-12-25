const { nz } = require('../utils/sanitize');

const isBinaryFlag = val => {
  if (typeof val === 'boolean') return true;
  if (val === 0 || val === 1) return true;
  const s = String(val ?? '').trim().toLowerCase();
  return s === '0' || s === '1' || s === 'true' || s === 'false';
};

const resolveDeviceId = req => (
  req.params?.id ?? req.body?.id ?? req.query?.id
);

const resolveLogId = req => (
  req.params?.id ?? req.body?.id ?? req.body?.log_id ?? req.query?.id
);

const DEVICE_UPDATABLE_FIELDS = [
  'user_id',
  'device_id',
  'imel_code',
  'imei_code',
  'mobile_version',
  'device_name',
  'brand',
  'manufacturer',
  'model',
  'platform',
  'os_version',
  'device_active',
  'app_version',
  'build_number',
  'bundle_id',
  'is_emulator',
  'fcm_token',
];

const LOG_UPDATABLE_FIELDS = [
  'user_id',
  'empCode',
  'emp_code',
  'ip',
  'type',
  'login_by',
];

exports.validateUpdateDevice = req => {
  const targetId = resolveDeviceId(req);
  if (!Number.isInteger(Number(targetId)) || Number(targetId) <= 0) {
    return 'Valid device id is required';
  }

  const body = req.body || {};
  const hasAny = DEVICE_UPDATABLE_FIELDS.some(field => body[field] !== undefined);
  if (!hasAny) {
    return 'Provide at least one field to update';
  }

  if (body.user_id !== undefined && !nz(body.user_id)) {
    return 'Valid user_id is required';
  }

  if (body.device_active !== undefined) {
    if (body.device_active === null || body.device_active === '' || !isBinaryFlag(body.device_active)) {
      return 'Valid device_active (0 or 1) is required';
    }
  }

  if (body.is_emulator !== undefined) {
    if (body.is_emulator === null || body.is_emulator === '' || !isBinaryFlag(body.is_emulator)) {
      return 'Valid is_emulator (0 or 1) is required';
    }
  }

  return null;
};

exports.validateUpdateLog = req => {
  const targetId = resolveLogId(req);
  if (!Number.isInteger(Number(targetId)) || Number(targetId) <= 0) {
    return 'Valid log id is required';
  }

  const body = req.body || {};
  const hasAny = LOG_UPDATABLE_FIELDS.some(field => body[field] !== undefined);
  if (!hasAny) {
    return 'Provide at least one field to update';
  }

  if (body.user_id !== undefined && !nz(body.user_id)) {
    return 'Valid user_id is required';
  }

  if (body.login_by !== undefined && !nz(body.login_by)) {
    return 'login_by cannot be empty';
  }

  return null;
};
