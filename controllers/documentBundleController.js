const documentBundleService = require('../services/documentBundleService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.listBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.listBundle(req.params.id, req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.downloadBundle = asyncHandler(async (req, res) => {
  const result = await documentBundleService.downloadBundle(
    req.params.id,
    req.user.id,
    req.body.keys,
  );
  return sendSuccess(res, result);
});

exports.generateBundlePdf = asyncHandler(async (req, res) => {
  const keys = req.body?.keys || req.query?.keys;
  const { buffer, filename, pages, skipped } = await documentBundleService.generateBundlePdfBuffer(
    req.params.id,
    req.user.id,
    keys,
  );

  const disposition = ['1', 'true'].includes(String(req.query?.download || '').toLowerCase())
    ? 'attachment'
    : 'inline';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('X-PDF-Pages', String(pages));
  if (skipped.length) {
    res.setHeader('X-PDF-Skipped', skipped.join(', '));
  }
  return res.send(buffer);
});
