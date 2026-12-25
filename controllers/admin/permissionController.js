const permissionService = require('../../services/permissionService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getPermissions = asyncHandler(async (req, res) => {
  const result = await permissionService.listPermissions(req.query);
  return sendSuccess(res, result);
});

exports.getMyPermissions = asyncHandler(async (req, res) => {
  const data = await permissionService.getPermissionByUser(req.user.id);
  return sendSuccess(res, { data });
});

exports.getAppPermissions = asyncHandler(async (req, res) => {
  const data = await permissionService.getAppPermissions(req.user.id);
  return sendSuccess(res, { data });
});

exports.getPermissionByUser = asyncHandler(async (req, res) => {
  const data = await permissionService.getPermissionByUser(req.params.userId);
  return sendSuccess(res, { data });
});

exports.createOrUpdatePermission = asyncHandler(async (req, res) => {
  const userId = resolveRequestId(req, ['userId', 'user_id', 'id'], 'user_id');
  const data = await permissionService.upsertPermission(userId, req.body);
  return sendSuccess(res, { message: 'Permissions saved successfully', data });
});

exports.deletePermission = asyncHandler(async (req, res) => {
  const targetUserId = resolveRequestId(req, ['userId', 'user_id', 'id'], 'user_id');
  const user_id = await permissionService.deletePermission(targetUserId);
  return sendSuccess(res, { message: 'Permissions deleted successfully', user_id });
});
