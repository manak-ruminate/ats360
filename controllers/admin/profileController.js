const profileService = require('../../services/profileService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

const makeProfileHandlers = kind => ({
  list: asyncHandler(async (req, res) => {
    const result = await profileService.listEntries(kind, req.params.candidateId, req.user.id, req.query);
    return sendSuccess(res, result);
  }),

  create: asyncHandler(async (req, res) => {
    const candidateId = resolveRequestId(req, ['candidateId', 'candidate_id', 'id'], 'candidate id');
    const data = await profileService.createEntry(
      kind,
      candidateId,
      req.user.id,
      req.body,
      req.files,
    );
    return sendSuccess(res, { data }, 201);
  }),

  createBulk: asyncHandler(async (req, res) => {
    const candidateId = resolveRequestId(req, ['candidateId', 'candidate_id', 'id'], 'candidate id');
    const data = await profileService.createBulkEntries(
      kind,
      candidateId,
      req.user.id,
      req.body,
      req.files,
    );
    return sendSuccess(res, { data }, 201);
  }),

  update: asyncHandler(async (req, res) => {
    const entryId = resolveRequestId(req, ['entryId', 'entry_id', 'id'], 'entry id');
    const data = await profileService.updateEntry(
      kind,
      entryId,
      req.user.id,
      req.body,
      req.files,
    );
    return sendSuccess(res, { data });
  }),

  remove: asyncHandler(async (req, res) => {
    await profileService.removeEntry(kind, req.params.entryId, req.user.id);
    return sendSuccess(res);
  }),
});

exports.education = makeProfileHandlers('education');
exports.experience = makeProfileHandlers('experience');
exports.idDocuments = makeProfileHandlers('idDocuments');

exports.createBulkProfile = asyncHandler(async (req, res) => {
  const candidateId = resolveRequestId(req, ['candidateId', 'candidate_id', 'id'], 'candidate id');
  const data = await profileService.createBulkProfile(
    candidateId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { data }, 201);
});
