exports.validateDownloadBundle = req => {
  const keys = Array.isArray(req.body?.keys) ? req.body.keys.map(String) : [];
  if (!keys.length) {
    return 'Select at least one document';
  }
  req.body.keys = keys;
  return null;
};

exports.validateGenerateBundle = req => {
  if (req.body?.keys !== undefined) {
    const keys = Array.isArray(req.body.keys) ? req.body.keys.map(String).filter(Boolean) : [];
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.body.keys = keys;
    return null;
  }

  if (req.query?.keys !== undefined) {
    const raw = Array.isArray(req.query.keys)
      ? req.query.keys
      : String(req.query.keys).split(',');
    const keys = raw.map(s => String(s).trim()).filter(Boolean);
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.query.keys = keys;
  }

  return null;
};
