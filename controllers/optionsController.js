const optionsService = require('../services/optionsService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getOptions = asyncHandler(async (req, res) => {
  const data = await optionsService.getOptions();
  return sendSuccess(res, { data });
});

exports.createOption = asyncHandler(async (req, res) => {
  await optionsService.createOption(req.body);
  return sendSuccess(res, {}, 201);
});
