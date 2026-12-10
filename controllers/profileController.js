const profileService = require('../services/profileService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const makeProfileHandlers = kind => ({
  list: asyncHandler(async (req, res) => {
    const result = await profileService.listEntries(kind, req.params.candidateId, req.user.id, req.query);
    return sendSuccess(res, result);
  }),

  create: asyncHandler(async (req, res) => {
    const data = await profileService.createEntry(
      kind,
      req.params.candidateId,
      req.user.id,
      req.body,
      req.files,
    );
    return sendSuccess(res, { data }, 201);
  }),

  createBulk: asyncHandler(async (req, res) => {
    const data = await profileService.createBulkEntries(
      kind,
      req.params.candidateId,
      req.user.id,
      req.body,
      req.files,
    );
    return sendSuccess(res, { data }, 201);
  }),

  update: asyncHandler(async (req, res) => {
    const data = await profileService.updateEntry(
      kind,
      req.params.entryId,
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
  const data = await profileService.createBulkProfile(
    req.params.candidateId,
    req.user.id,
    req.body,
    req.files,
  );
  return sendSuccess(res, { data }, 201);
});
