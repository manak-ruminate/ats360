const documentBundleService = require('../services/documentBundleService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.listBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.listBundle(req.params.id, req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.downloadBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.downloadBundle(
    req.params.id,
    req.user.id,
    req.body.keys,
  );
  return sendSuccess(res, result);
});
