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

exports.validateDownloadBundleZip = req => {
  if (req.body?.keys !== undefined) {
    const keys = Array.isArray(req.body.keys) ? req.body.keys.map(String).filter(Boolean) : [];
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.body.keys = keys;
  }

  const rawIds = req.body?.candidate_ids !== undefined
    ? req.body.candidate_ids
    : (req.params?.id !== undefined ? [req.params.id] : []);

  if (!Array.isArray(rawIds) || !rawIds.length) {
    return 'Select at least one candidate';
  }

  const candidateIds = [];
  for (const val of rawIds) {
    const n = Number(val);
    if (!Number.isInteger(n) || n <= 0) {
      return 'Valid candidate_ids are required';
    }
    if (!candidateIds.includes(n)) candidateIds.push(n);
  }
  req.body.candidate_ids = candidateIds;
  return null;
};
