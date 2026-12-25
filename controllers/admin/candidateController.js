const candidateService = require('../../services/candidateService');
const videoUploadService = require('../../services/videoUploadService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { emitCandidateProfile } = require('../../config/socket');
const { sendSuccess } = require('../../utils/response');

exports.getCandidates = asyncHandler(async (req, res) => {
  const result = await candidateService.listCandidates(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.getCandidatesView = asyncHandler(async (req, res) => {
  const result = await candidateService.listCandidatesView(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.getCandidateById = asyncHandler(async (req, res) => {
  const data = await candidateService.getCandidateById(
    req.params.id ?? req.query.id ?? null,
    req.user,
  );
  emitCandidateProfile([req.user.id], data);
  return sendSuccess(res, { data });
});

exports.createCandidate = asyncHandler(async (req, res) => {
  console.log(req.body);
  const data = await candidateService.createCandidate(req.user.id, req.body, req.files);
  return sendSuccess(res, { message: 'Candidate created', data }, 201);
});

exports.updateCandidateDocuments = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id', 'candidate_id'], 'candidate id');
  const data = await candidateService.updateCandidateDocuments(
    id,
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

exports.uploadVideoChunk = asyncHandler(async (req, res) => {
  const data = await videoUploadService.uploadVideoChunk({
    userId: req.user.id,
    candidateId: req.params.id || req.body?.candidate_id || req.body?.id || req.query?.candidate_id || req.query?.id || null,
    body: req.body,
    query: req.query,
    files: req.files,
    rawBuffer: req.rawChunkBuffer || null,
  });
  return sendSuccess(res, {
    message: data.completed ? 'Video uploaded successfully' : 'Chunk uploaded successfully',
    data,
  });
});

exports.completeVideoUpload = asyncHandler(async (req, res) => {
  const data = await videoUploadService.completeVideoUpload({
    userId: req.user.id,
    candidateId: req.params.id || req.body?.candidate_id || req.body?.id || req.query?.candidate_id || req.query?.id || null,
    body: req.body,
    query: req.query,
  });
  return sendSuccess(res, { message: 'Video uploaded successfully', data });
});

exports.getVideoUploadStatus = asyncHandler(async (req, res) => {
  const data = await videoUploadService.getVideoUploadStatus(req.query);
  return sendSuccess(res, { data });
});
