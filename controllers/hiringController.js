const hiringService = require('../services/hiringService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getCandidateHirings = asyncHandler(async (req, res) => {
  const result = await hiringService.getCandidateHirings(req.params.candidateId, req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.createCandidateHiring = asyncHandler(async (req, res) => {
  const data = await hiringService.createCandidateHiring(
    req.params.candidateId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { message: 'Hiring & deployment record saved', data }, 201);
});

exports.updateCandidateHiring = asyncHandler(async (req, res) => {
  const data = await hiringService.updateCandidateHiring(
    req.params.hiringId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { message: 'Hiring record updated', data });
});
