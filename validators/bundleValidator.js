exports.validateDownloadBundle = req => {
  const keys = Array.isArray(req.body?.keys) ? req.body.keys.map(String) : [];
  if (!keys.length) {
    return 'Select at least one document';
  }
  req.body.keys = keys;
  return null;
};
