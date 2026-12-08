const viewService = require('../services/viewService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getCandidateView = asyncHandler(async (req, res) => {
  const data = await viewService.getCandidateView(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.getAgentView = asyncHandler(async (req, res) => {
  const data = await viewService.getAgentView(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.getCompanyView = asyncHandler(async (req, res) => {
  const data = await viewService.getCompanyView(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.getInterviewView = asyncHandler(async (req, res) => {
  const data = await viewService.getInterviewView(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});
