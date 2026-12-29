const parseKeyList = raw => {
  const arr = Array.isArray(raw) ? raw : String(raw).split(',');
  return arr.map(s => String(s).trim()).filter(Boolean);
};

exports.validateDownloadBundle = req => {
  const keys = req.body?.keys !== undefined ? parseKeyList(req.body.keys) : [];
  if (!keys.length) {
    return 'Select at least one document';
  }
  req.body.keys = keys;

  const rawInterviewId = req.body?.interview_id ?? req.query?.interview_id;
  if (rawInterviewId !== undefined && rawInterviewId !== null && String(rawInterviewId).trim() !== '') {
    const ivId = Number(rawInterviewId);
    if (!Number.isInteger(ivId) || ivId <= 0) {
      return 'Valid interview_id is required';
    }
    req.body.interview_id = ivId;
  }
  return null;
};

exports.validateGenerateBundle = req => {
  if (req.body?.keys !== undefined) {
    const keys = parseKeyList(req.body.keys);
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.body.keys = keys;
    return null;
  }

  if (req.query?.keys !== undefined) {
    const keys = parseKeyList(req.query.keys);
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.query.keys = keys;
  }

  return null;
};

exports.validateDownloadBundleZip = req => {
  if (req.body?.keys !== undefined) {
    const keys = parseKeyList(req.body.keys);
    if (!keys.length) {
      return 'Select at least one document';
    }
    req.body.keys = keys;
  }

  const rawInterviewId = req.body?.interview_id ?? req.query?.interview_id;
  let interviewId = null;
  if (rawInterviewId !== undefined && rawInterviewId !== null && String(rawInterviewId).trim() !== '') {
    interviewId = Number(rawInterviewId);
    if (!Number.isInteger(interviewId) || interviewId <= 0) {
      return 'Valid interview_id is required';
    }
    req.body.interview_id = interviewId;
  }

  const rawIds = req.body?.candidate_ids !== undefined
    ? req.body.candidate_ids
    : (req.params?.id !== undefined ? [req.params.id] : []);

  if (!interviewId && (!Array.isArray(rawIds) || !rawIds.length)) {
    return 'Select at least one candidate';
  }

  if (req.body?.candidate_ids !== undefined && (!Array.isArray(rawIds) || !rawIds.length)) {
    return 'Select at least one candidate';
  }

  const candidateIds = [];
  if (Array.isArray(rawIds)) {
    for (const val of rawIds) {
      const n = Number(val);
      if (!Number.isInteger(n) || n <= 0) {
        return 'Valid candidate_ids are required';
      }
      if (!candidateIds.includes(n)) candidateIds.push(n);
    }
  }
  req.body.candidate_ids = candidateIds;
  return null;
};
