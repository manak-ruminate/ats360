const agentService = require('../../services/agentService');
const agentDashboardService = require('../../services/agentDashboardService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getAgents = asyncHandler(async (req, res) => {
  const result = await agentService.listAgents(req.user, req.query);
  return sendSuccess(res, result);
});

exports.getAgentCandidates = asyncHandler(async (req, res) => {
  const result = await agentService.listAgentCandidates(req.user, req.query, req.params.id ?? null);
  return sendSuccess(res, result);
});

exports.getAgentCandidateById = asyncHandler(async (req, res) => {
  const data = await agentService.getAgentCandidateById(req.params.id, req.user);
  return sendSuccess(res, { data });
});

exports.getAgentDashboard = asyncHandler(async (req, res) => {
  const agentId = req.params.id ?? req.query.agent_id ?? null;
  const data = await agentDashboardService.getAgentDashboard(req.user, agentId);
  return sendSuccess(res, { data });
});

exports.getAppAgentDashboard = asyncHandler(async (req, res) => {
  const agentId = req.params.id ?? req.query.agent_id ?? null;
  const data = await agentDashboardService.getAppAgentDashboard(req.user, agentId);
  return sendSuccess(res, { data });
});

exports.createAgent = asyncHandler(async (req, res) => {
  const data = await agentService.createAgent(req.user, req.body, req.file);
  return sendSuccess(res, { message: 'Agent created successfully', data }, 201);
});

exports.updateAgent = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id', 'agent_id'], 'agent id');
  const data = await agentService.updateAgent(id, req.user, req.body, req.file);
  return sendSuccess(res, { message: 'Agent updated successfully', data });
});

exports.deleteAgent = asyncHandler(async (req, res) => {
  const id = await agentService.deleteAgent(req.params.id, req.user);
  return sendSuccess(res, { message: 'Agent deleted successfully', id });
});
