const hiringService = require('../../services/hiringService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getCandidateHirings = asyncHandler(async (req, res) => {
  const result = await hiringService.getCandidateHirings(req.params.candidateId, req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.createCandidateHiring = asyncHandler(async (req, res) => {
  const candidateId = resolveRequestId(req, ['candidateId', 'candidate_id', 'id'], 'candidate id');
  const data = await hiringService.createCandidateHiring(
    candidateId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { message: 'Hiring & deployment record saved', data }, 201);
});

exports.updateCandidateHiring = asyncHandler(async (req, res) => {
  const hiringId = resolveRequestId(req, ['hiringId', 'hiring_id', 'id'], 'hiring id');
  const data = await hiringService.updateCandidateHiring(
    hiringId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { message: 'Hiring record updated', data });
});
