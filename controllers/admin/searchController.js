const searchService = require('../../services/searchService');
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');

exports.globalSearch = asyncHandler(async (req, res) => {
  const data = await searchService.globalSearch(req.user, req.query.q);
  return sendSuccess(res, { data });
});
