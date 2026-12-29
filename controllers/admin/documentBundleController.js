const documentBundleService = require('../../services/documentBundleService');
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');

exports.listBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.listBundle(req.params.id, req.user, req.query);
  return sendSuccess(res, result);
});

exports.downloadBundle = asyncHandler(async (req, res) => {
  const interviewId = req.body?.interview_id ?? req.query?.interview_id ?? null;
  const result = await documentBundleService.downloadBundle(
    req.params.id,
    req.user,
    req.body.keys,
    { interviewId },
  );
  return sendSuccess(res, result);
});

exports.downloadBundleZip = asyncHandler(async (req, res) => {
  const candidateIds = req.body?.candidate_ids?.length
    ? req.body.candidate_ids
    : (req.params?.id ? [req.params.id] : []);
  const interviewId = req.body?.interview_id ?? req.query?.interview_id ?? null;
  const keys = req.body?.keys;
  const wantsJson =
    ['0', 'false'].includes(String(req.query?.download ?? '').toLowerCase()) ||
    ['1', 'true'].includes(String(req.query?.json ?? '').toLowerCase()) ||
    String(req.query?.format ?? '').toLowerCase() === 'json';

  if (wantsJson) {
    const result = await documentBundleService.downloadBundleZip(candidateIds, req.user, keys, { interviewId });
    return sendSuccess(res, result);
  }

  const { buffer, filename, files, skipped_candidates } = await documentBundleService.generateBundleZipBuffer(
    candidateIds,
    req.user,
    keys,
    { interviewId },
  );
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, X-ZIP-Files, X-ZIP-Skipped');
  res.setHeader('X-ZIP-Files', String(files.length));
  if (skipped_candidates.length) {
    res.setHeader('X-ZIP-Skipped', skipped_candidates.map(s => s.candidate_id).join(','));
  }
  return res.end(buffer);
});

exports.generateBundlePdf = asyncHandler(async (req, res) => {
  const keys = req.body?.keys || req.query?.keys;
  const { buffer, filename, pages, skipped } = await documentBundleService.generateBundlePdfBuffer(
    req.params.id,
    req.user,
    keys,
  );

  const disposition = ['1', 'true'].includes(String(req.query?.download || '').toLowerCase())
    ? 'attachment'
    : 'inline';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, X-PDF-Pages, X-PDF-Skipped');
  res.setHeader('X-PDF-Pages', String(pages));
  if (skipped.length) {
    res.setHeader('X-PDF-Skipped', skipped.join(', '));
  }
  return res.end(buffer);
});
