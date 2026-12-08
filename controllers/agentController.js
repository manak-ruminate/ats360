const agentService = require('../services/agentService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getAgents = asyncHandler(async (req, res) => {
  const result = await agentService.listAgents(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.createAgent = asyncHandler(async (req, res) => {
  const data = await agentService.createAgent(req.user.id, req.body, req.file);
  return sendSuccess(res, { message: 'Agent created successfully', data }, 201);
});

exports.updateAgent = asyncHandler(async (req, res) => {
  const data = await agentService.updateAgent(req.params.id, req.user.id, req.body, req.file);
  return sendSuccess(res, { message: 'Agent updated successfully', data });
});

exports.deleteAgent = asyncHandler(async (req, res) => {
  const id = await agentService.deleteAgent(req.params.id, req.user.id);
  return sendSuccess(res, { message: 'Agent deleted successfully', id });
});
