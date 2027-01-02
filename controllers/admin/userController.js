const userService = require('../../services/userService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getUsers = asyncHandler(async (req, res) => {
  const result = await userService.listUsers(req.query);
  return sendSuccess(res, result);
});

exports.getUserById = asyncHandler(async (req, res) => {
  const data = await userService.getUserById(req.params.id);
  return sendSuccess(res, { data });
});

exports.createUser = asyncHandler(async (req, res) => {
  const data = await userService.createUser(req.body);
  return sendSuccess(res, { message: 'User created successfully', data }, 201);
});

exports.updateUser = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id', 'user_id'], 'user id');
  const data = await userService.updateUser(id, req.body);
  return sendSuccess(res, { message: 'User updated successfully', data });
});

exports.deleteUser = asyncHandler(async (req, res) => {
  const targetId = resolveRequestId(req, ['id', 'user_id'], 'user id');
  const id = await userService.deleteUser(targetId, req.user.id);
  return sendSuccess(res, { message: 'User deleted successfully', id });
});

exports.deactivateAllUsers = asyncHandler(async (req, res) => {
  const data = await userService.deactivateAllUsers(req.user.id, req.body);
  return sendSuccess(res, { message: 'Users deactivated successfully', data });
});

exports.activateAllUsers = asyncHandler(async (req, res) => {
  const data = await userService.activateAllUsers(req.body, req.user.id);
  return sendSuccess(res, { message: 'Users activated successfully', data });
});
