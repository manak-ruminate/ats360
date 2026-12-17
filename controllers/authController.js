const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  return sendSuccess(res, result);
});

exports.getAppProfile = asyncHandler(async (req, res) => {
  const data = await authService.getAppProfile(req.user.id);
  return sendSuccess(res, { data });
});
