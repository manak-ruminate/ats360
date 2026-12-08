const documentBundleService = require('../services/documentBundleService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.listBundle = asyncHandler(async (req, res) => {
  const data = await documentBundleService.listBundle(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.downloadBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.downloadBundle(
    req.params.id,
    req.user.id,
    req.body.keys,
  );
  return sendSuccess(res, result);
});
