const deviceLogService = require('../../services/deviceLogService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getDevices = asyncHandler(async (req, res) => {
  const result = await deviceLogService.listDevices(req.user, req.query);
  return sendSuccess(res, result);
});

exports.getUserDevices = asyncHandler(async (req, res) => {
  const result = await deviceLogService.listDevices(req.user, req.query, { ownOnly: true });
  return sendSuccess(res, result);
});

exports.updateDevice = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id'], 'device id');
  const data = await deviceLogService.updateDevice(id, req.body);
  return sendSuccess(res, { message: 'Device updated successfully', data });
});

exports.getLogInfo = asyncHandler(async (req, res) => {
  const result = await deviceLogService.listLogInfo(req.user, req.query);
  return sendSuccess(res, result);
});

exports.updateLogInfo = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id', 'log_id'], 'log id');
  const data = await deviceLogService.updateLogInfo(id, req.body);
  return sendSuccess(res, { message: 'Log updated successfully', data });
});
