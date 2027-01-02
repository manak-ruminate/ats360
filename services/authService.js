const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AppError = require('../errors/AppError');
const { env } = require('../config/env');
const { nz, toBool } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { emitUserProfileRefresh } = require('../config/socket');
const { User, Role, Permission, Agent, Company, Device, LogInfo, PasswordResetToken, SystemSetting, Op, sequelize } = require('../models');

const formatDeviceRow = row => (row ? { ...row, is_emulator: Boolean(row.is_emulator) } : null);

const saveLoginDevice = async (userId, payload = {}) => {
  const src = payload?.device && typeof payload.device === 'object' ? { ...payload, ...payload.device } : payload;
  const deviceId = nz(src.device_id);
  const imelCode = nz(src.imel_code ?? src.imei_code);
  const brand = nz(src.brand);
  const manufacturer = nz(src.manufacturer);
  const model = nz(src.model);
  const platform = nz(src.platform);
  const osVersion = nz(src.os_version);
  const mobileVersion = nz(src.mobile_version);
  const deviceName = nz(src.device_name);
  const appVersion = nz(src.app_version);
  const buildNumber = nz(src.build_number);
  const bundleId = nz(src.bundle_id);
  const fcmToken = nz(src.fcm_token);
  const hasIsEmulator = src.is_emulator !== undefined && src.is_emulator !== null && src.is_emulator !== '';
  const hasDeviceActive = src.device_active !== undefined && src.device_active !== null && src.device_active !== '';

  const hasAnyDeviceField = Boolean(
    deviceId || imelCode || brand || manufacturer || model || platform ||
    osVersion || mobileVersion || deviceName || appVersion || buildNumber ||
    bundleId || fcmToken || hasIsEmulator || hasDeviceActive ||
    (payload?.device && typeof payload.device === 'object'),
  );
  if (!hasAnyDeviceField) {
    return null;
  }

  const cleanUserId = String(userId);
  const cleanImel = imelCode || deviceId || '';
  const cleanMobileVersion = mobileVersion || osVersion || '';
  const cleanDeviceName = deviceName || model || '';
  const cleanActive = hasDeviceActive ? (toBool(src.device_active) ? 1 : 0) : 1;
  const cleanEmulator = hasIsEmulator ? (toBool(src.is_emulator) ? 1 : 0) : 0;

  let existing = null;
  if (deviceId) {
    existing = await Device.findOne({
      where: { user_id: cleanUserId, device_id: { [Op.in]: exactMatchCandidates(deviceId) } },
    });
  }
  if (!existing && cleanImel) {
    existing = await Device.findOne({
      where: { user_id: cleanUserId, imel_code: { [Op.in]: exactMatchCandidates(cleanImel) } },
    });
  }
  if (!existing && fcmToken) {
    existing = await Device.findOne({
      where: { user_id: cleanUserId, fcm_token: { [Op.in]: exactMatchCandidates(fcmToken) } },
    });
  }

  if (existing) {
    if (Number(existing.device_active) === 0) {
      throw new AppError('Your device is inactive. Please contact admin.', 403);
    }

    await existing.update({
      device_id: deviceId !== null ? deviceId : existing.device_id,
      imel_code: cleanImel || existing.imel_code,
      mobile_version: cleanMobileVersion || existing.mobile_version,
      device_name: cleanDeviceName || existing.device_name,
      brand: brand !== null ? brand : existing.brand,
      manufacturer: manufacturer !== null ? manufacturer : existing.manufacturer,
      model: model !== null ? model : existing.model,
      platform: platform !== null ? platform : existing.platform,
      os_version: osVersion !== null ? osVersion : existing.os_version,
      device_active: hasDeviceActive ? cleanActive : existing.device_active,
      app_version: appVersion !== null ? appVersion : existing.app_version,
      build_number: buildNumber !== null ? buildNumber : existing.build_number,
      bundle_id: bundleId !== null ? bundleId : existing.bundle_id,
      is_emulator: hasIsEmulator ? cleanEmulator : existing.is_emulator,
      fcm_token: fcmToken !== null ? fcmToken : existing.fcm_token,
      update_by: Number(userId) || existing.update_by,
    });
    return formatDeviceRow(existing.get({ plain: true }));
  }

  const created = await Device.create({
    user_id: cleanUserId,
    device_id: deviceId,
    imel_code: cleanImel,
    mobile_version: cleanMobileVersion,
    device_name: cleanDeviceName,
    brand,
    manufacturer,
    model,
    platform,
    os_version: osVersion,
    device_active: cleanActive,
    app_version: appVersion,
    build_number: buildNumber,
    bundle_id: bundleId,
    is_emulator: cleanEmulator,
    fcm_token: fcmToken,
    created_by: Number(userId) || null,
    update_by: Number(userId) || null,
  });
  return formatDeviceRow(created.get({ plain: true }));
};

const saveWebLoginInfo = async (user, body = {}) => {
  const now = new Date();
  const created = await LogInfo.create({
    user_id: String(user.id),
    empCode: nz(body.empCode ?? body.emp_code),
    ip: nz(body.ip),
    type: nz(body.type) || 'web',
    login_by: (nz(body.login_by) || 'direct').slice(0, 32),
    created_at: now.toISOString().slice(0, 10),
    updated_at: now,
    created_by: Number(user.id) || null,
    update_by: Number(user.id) || null,
  });
  return created.get({ plain: true });
};

/**
 * Authenticate a user by email and password and issue a signed JWT.
 */
exports.login = async (body = {}) => {
  const { email, password } = body;
  const [user, systemOff] = await Promise.all([
    User.findOne({
      where: { email: { [Op.in]: exactMatchCandidates(email, { caseInsensitive: true }) } },
      attributes: ['id', 'name', 'email', 'password_hash', 'role', 'role_id', 'is_active'],
      include: [
        { model: Permission, as: 'permission', required: false },
      ],
    }),
    SystemSetting.getSystemOff(),
  ]);
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }
  const isAdminAccount =
    String(user.role || '').toLowerCase() === 'admin' || Number(user.role_id) === 1;
  if (Number(user.is_active) === 0 || (!isAdminAccount && Number(systemOff) === 0)) {
    throw new AppError('Your account is inactive. Please contact admin.', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const permissions = user.permission ? user.permission.get({ plain: true }) : null;
  const device = await saveLoginDevice(user.id, body);
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, role_id: user.role_id },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn },
  );
  const isExplicitWeb = String(body?.type || '').trim().toLowerCase() === 'web';
  const logInfo = !device || isExplicitWeb ? await saveWebLoginInfo(user, body) : null;

  let shouldDeactivateOnLogin = true;
  if (isAdminAccount) {
    const otherActiveAdmins = await User.count({
      where: {
        id: { [Op.ne]: user.id },
        is_active: 1,
        [Op.or]: [{ role_id: 1 }, { role: 'admin' }],
      },
    });
    // Avoid permanently locking out the sole active admin in the system
    if (otherActiveAdmins === 0) {
      shouldDeactivateOnLogin = false;
    }
  }

  let effectiveIsActive = Number(user.is_active ?? 1);
  if (shouldDeactivateOnLogin) {
    await User.update({ is_active: 0 }, { where: { id: user.id } });
    if (device?.id) {
      await Device.update({ device_active: 0 }, { where: { id: device.id } });
      device.device_active = 0;
    }
    effectiveIsActive = 0;
    emitUserProfileRefresh([user.id]).catch(() => {});
  }

  return {
    token,
    system_off: systemOff,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      role_id: user.role_id,
      is_active: effectiveIsActive,
      system_off: systemOff,
      permissions,
    },
    deactivated_after_login: shouldDeactivateOnLogin,
    ...(device ? { device } : {}),
    ...(logInfo ? { log_info: logInfo } : {}),
  };
};

/**
 * Fetch the currently logged-in user's profile, linked agent/company details, devices, and permissions.
 */
exports.getAppProfile = async userId => {
  const [user, systemOff] = await Promise.all([
    User.findByPk(userId, {
      attributes: ['id', 'name', 'email', 'role', 'role_id', 'is_active', 'created_at', 'updated_at'],
      include: [
        { model: Role, as: 'roleInfo', attributes: ['id', 'name'], required: false },
        { model: Permission, as: 'permission', required: false },
      ],
    }),
    SystemSetting.getSystemOff(),
  ]);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const plain = user.get({ plain: true });
  const roleName = String(plain.role || plain.roleInfo?.name || '').toLowerCase();
  const isAgent = roleName === 'agent' || Number(plain.role_id) === 3;
  const isCompany = roleName === 'company' || Number(plain.role_id) === 2;

  const [agent, company, rawDevices] = await Promise.all([
    isAgent
      ? Agent.findOne({
          where: { user_id: plain.id },
          attributes: ['id', 'user_id', 'name', 'phone', 'channel_type', 'photo_url', 'created_at', 'updated_at'],
          raw: true,
        })
      : null,
    isCompany
      ? Company.findOne({
          where: { user_id: plain.id, is_active: 1 },
          attributes: ['id', 'user_id', 'name', 'code', 'country', 'is_active', 'created_at', 'updated_at'],
          raw: true,
        })
      : null,
    Device.findAll({
      where: { user_id: String(plain.id) },
      order: [
        ['device_active', 'DESC'],
        ['updated_at', 'DESC'],
        ['id', 'DESC'],
      ],
      raw: true,
    }),
  ]);

  const devices = rawDevices.map(formatDeviceRow);

  const permissions = {};
  Permission.PERMISSION_FIELDS.forEach(field => {
    permissions[field] = plain.permission?.[field] ? 1 : 0;
  });

  return {
    id: plain.id,
    name: plain.name,
    email: plain.email,
    role: plain.role,
    role_id: plain.role_id,
    role_name: plain.roleInfo?.name || plain.role,
    is_active: Number(plain.is_active ?? 1),
    system_off: systemOff,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    agent,
    company,
    device: devices[0] || null,
    devices,
    permissions,
  };
};

const RESET_OTP_TTL_MINUTES = 15;
const sha256Hex = value => crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');

const findUserByEmail = async email => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  return User.findOne({
    where: { email: { [Op.in]: exactMatchCandidates(cleanEmail, { caseInsensitive: true }) } },
    attributes: ['id', 'name', 'email', 'password_hash', 'is_active'],
  });
};

const trySendResetEmail = async ({ to, name, otp, resetToken }) => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return false;
  }
  try {
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Password Reset OTP - Candidate360',
      text: `Hello ${name || ''},\n\nYour password reset OTP is ${otp} (valid for ${RESET_OTP_TTL_MINUTES} minutes).\nReset token: ${resetToken}\n`,
    });
    return true;
  } catch (err) {
    console.error('Password reset email send failed:', err.message);
    return false;
  }
};

const findActiveResetRecord = async ({ email, otp, resetToken }) => {
  const now = new Date();
  const baseWhere = { used_at: null, expires_at: { [Op.gt]: now } };

  if (resetToken) {
    const tokenRecord = await PasswordResetToken.findOne({
      where: { ...baseWhere, token_hash: sha256Hex(`token:${String(resetToken).trim()}`) },
      order: [['id', 'DESC']],
    });
    if (!tokenRecord) {
      throw new AppError('Invalid or expired reset token', 400);
    }
    const user = await User.findByPk(tokenRecord.user_id, { attributes: ['id', 'email'] });
    if (!user) {
      throw new AppError('User not found', 404);
    }
    return { record: tokenRecord, user };
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new AppError('Invalid or expired OTP', 400);
  }
  const otpRecord = await PasswordResetToken.findOne({
    where: {
      ...baseWhere,
      user_id: user.id,
      otp_hash: sha256Hex(`otp:${user.id}:${String(otp).trim()}`),
    },
    order: [['id', 'DESC']],
  });
  if (!otpRecord) {
    throw new AppError('Invalid or expired OTP', 400);
  }
  return { record: otpRecord, user };
};

/**
 * Change password for an authenticated user after verifying current password.
 */
exports.changePassword = async (userId, body = {}) => {
  const oldPassword = String(body.old_password ?? body.current_password ?? body.password ?? '');
  const newPassword = String(body.new_password || '');

  const user = await User.findByPk(userId, {
    attributes: ['id', 'email', 'password_hash'],
  });
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isMatch = await bcrypt.compare(oldPassword, user.password_hash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect', 400);
  }

  const sameAsOld = await bcrypt.compare(newPassword, user.password_hash);
  if (sameAsOld) {
    throw new AppError('New password must be different from current password', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await user.update({ password_hash: passwordHash });

  return { user_id: user.id, email: user.email };
};

/**
 * Initiate forgot-password flow by generating a 15-minute 6-digit OTP and reset token.
 */
exports.forgotPassword = async (body = {}) => {
  const user = await findUserByEmail(body.email);
  if (!user) {
    throw new AppError('No account found with this email', 404);
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const resetToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + RESET_OTP_TTL_MINUTES * 60 * 1000);

  await sequelize.transaction(async transaction => {
    await PasswordResetToken.update(
      { used_at: new Date() },
      { where: { user_id: user.id, used_at: null }, transaction },
    );
    await PasswordResetToken.create(
      {
        user_id: user.id,
        otp_hash: sha256Hex(`otp:${user.id}:${otp}`),
        token_hash: sha256Hex(`token:${resetToken}`),
        expires_at: expiresAt,
      },
      { transaction },
    );
  });

  const sentByEmail = await trySendResetEmail({
    to: user.email,
    name: user.name,
    otp,
    resetToken,
  });

  return {
    email: user.email,
    expires_in_minutes: RESET_OTP_TTL_MINUTES,
    expires_at: expiresAt.toISOString(),
    delivery: sentByEmail ? 'email' : 'response',
    ...(!sentByEmail ? { otp, reset_token: resetToken } : {}),
  };
};

/**
 * Verify a password-reset OTP for a given email without consuming it yet.
 */
exports.verifyResetOtp = async (body = {}) => {
  const { record, user } = await findActiveResetRecord({
    email: body.email,
    otp: body.otp,
  });
  return {
    valid: true,
    email: user.email,
    expires_at: record.expires_at,
  };
};

/**
 * Reset password using either (email + otp) or reset_token.
 */
exports.resetPassword = async (body = {}) => {
  const newPassword = String(body.new_password ?? body.password ?? '');
  const { record, user } = await findActiveResetRecord({
    email: body.email,
    otp: body.otp,
    resetToken: body.reset_token ?? body.token,
  });

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await sequelize.transaction(async transaction => {
    await user.update({ password_hash: passwordHash }, { transaction });
    await record.update({ used_at: new Date() }, { transaction });
    await PasswordResetToken.update(
      { used_at: new Date() },
      { where: { user_id: user.id, used_at: null }, transaction },
    );
  });

  return { user_id: user.id, email: user.email };
};
