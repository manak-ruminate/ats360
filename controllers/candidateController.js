const candidateService = require('../services/candidateService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getCandidates = asyncHandler(async (req, res) => {
  const result = await candidateService.listCandidates(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.getCandidatesView = asyncHandler(async (req, res) => {
  const result = await candidateService.listCandidatesView(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.getCandidateById = asyncHandler(async (req, res) => {
  const data = await candidateService.getCandidateById(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.createCandidate = asyncHandler(async (req, res) => {
  console.log(req.body);
  const data = await candidateService.createCandidate(req.user.id, req.body, req.files);
  return sendSuccess(res, { message: 'Candidate created', data }, 201);
});

exports.updateCandidateDocuments = asyncHandler(async (req, res) => {
  const data = await candidateService.updateCandidateDocuments(
    req.params.id,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { message: 'Profile updated', data });
});

exports.deleteCandidate = asyncHandler(async (req, res) => {
  const id = await candidateService.deleteCandidate(req.params.id, req.user.id);
  return sendSuccess(res, { message: 'Candidate deleted successfully', id });
});
