const interviewService = require('../../services/interviewService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getInterviews = asyncHandler(async (req, res) => {
  const result = await interviewService.listInterviews(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.getInterviewOptions = asyncHandler(async (req, res) => {
  const result = await interviewService.listInterviewOptions(req.query);
  return sendSuccess(res, result);
});

exports.getInterviewSlotCandidates = asyncHandler(async (req, res) => {
  const params = {
    ...(req.query || {}),
    ...(req.body || {}),
    ...(req.params?.id ? { interview_id: req.params.id } : {}),
  };
  const result = await interviewService.getInterviewSlotCandidates(params);
  return sendSuccess(res, result);
});

exports.updateInterviewSlotCandidate = asyncHandler(async (req, res) => {
  const result = await interviewService.updateInterviewSlotCandidate({
    ...(req.query || {}),
    ...(req.body || {}),
  });
  return sendSuccess(res, { message: 'Candidate interview slot updated successfully', ...result });
});

exports.getInterviewById = asyncHandler(async (req, res) => {
  const data = await interviewService.getInterviewById(req.params.id, req.user.id);
  return sendSuccess(res, { data });
});

exports.createInterview = asyncHandler(async (req, res) => {
  const data = await interviewService.createInterview(req.user.id, req.body);
  return sendSuccess(res, { message: 'Interview scheduled successfully', data }, 201);
});

exports.updateInterview = asyncHandler(async (req, res) => {
  const id = req.params.id || req.body?.id || req.body?.interview_id || req.query?.id;
  const data = await interviewService.updateInterview(id, req.user.id, req.body);
  return sendSuccess(res, { message: 'Interview updated successfully', data });
});

exports.assignCandidatesToInterview = asyncHandler(async (req, res) => {
  const assigned = await interviewService.assignCandidatesToInterview(
    req.params.id,
    req.user.id,
    req.body,
  );
  return sendSuccess(res, { message: 'Candidates assigned to interview', assigned });
});

exports.updateInterviewAttempt = asyncHandler(async (req, res) => {
  const attemptId = resolveRequestId(req, ['attemptId', 'attempt_id', 'id'], 'attempt id');
  const data = await interviewService.updateInterviewAttempt(
    attemptId,
    req.user.id,
    req.body,
  );
  return sendSuccess(res, { message: 'Interview result updated', data });
});

exports.bulkUpdateInterviewAttempts = asyncHandler(async (req, res) => {
  const data = await interviewService.bulkUpdateInterviewAttempts(req.user.id, req.body);
  return sendSuccess(res, { message: 'Interview results updated', data });
});

exports.getCandidateInterviewHistory = asyncHandler(async (req, res) => {
  const result = await interviewService.getCandidateInterviewHistory(
    req.params.candidateId,
    req.user.id,
    req.query,
  );
  return sendSuccess(res, result);
});

exports.deleteInterview = asyncHandler(async (req, res) => {
  const id = await interviewService.deleteInterview(req.params.id, req.user.id);
  return sendSuccess(res, { id });
});
