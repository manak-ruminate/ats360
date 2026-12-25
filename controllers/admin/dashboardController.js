const dashboardService = require('../../services/dashboardService');
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');

exports.getDashboardStats = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardStats(req.user, req.query);
  return sendSuccess(res, { data });
});
