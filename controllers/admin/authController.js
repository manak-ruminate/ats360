const authService = require('../../services/authService');
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');

const getClientIp = req => {
  const fwd = req.headers['x-forwarded-for'];
  const raw =
    (typeof fwd === 'string' && fwd.split(',')[0].trim()) ||
    req.headers['x-real-ip'] ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  return raw ? String(raw).replace(/^::ffff:/, '') : null;
};

exports.login = asyncHandler(async (req, res) => {
  const result = await authService.login({
    ...(req.body || {}),
    ip: req.body?.ip || getClientIp(req),
  });
  return sendSuccess(res, result);
});

exports.getAppProfile = asyncHandler(async (req, res) => {
  const data = await authService.getAppProfile(req.user.id);
  return sendSuccess(res, { data });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const data = await authService.changePassword(req.user.id, req.body);
  return sendSuccess(res, { message: 'Password changed successfully', data });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body);
  return sendSuccess(res, { message: 'Password reset OTP generated successfully', data });
});

exports.verifyResetOtp = asyncHandler(async (req, res) => {
  const data = await authService.verifyResetOtp(req.body);
  return sendSuccess(res, { message: 'OTP verified successfully', data });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const data = await authService.resetPassword(req.body);
  return sendSuccess(res, { message: 'Password reset successfully', data });
});
