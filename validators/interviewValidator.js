const ATTEMPT_STATUSES = ['PENDING', 'SELECTED', 'REJECTED', 'ABSENT'];

const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

const hasInvalidId = val => {
  if (val === undefined || val === null || val === '') return false;
  const arr = Array.isArray(val) ? val : [val];
  return arr.some(v => v !== undefined && v !== null && v !== '' && (!Number.isInteger(Number(v)) || Number(v) <= 0));
};

const validateSlots = slots => {
  const clean = slots.map(s => ({
    location: String(s.location || '').trim(),
    date: String(s.interview_date || '').split('T')[0],
    candidate_id: s.candidate_id,
    candidate_ids: s.candidate_ids,
  }));
  if (clean.some(s => !s.location || !isDay(s.date))) {
    return 'Every row needs a location and a valid date';
  }
  if (clean.some(s => hasInvalidId(s.candidate_id) || hasInvalidId(s.candidate_ids))) {
    return 'Invalid candidate_id in slot';
  }
  const dates = clean.map(s => s.date);
  if (new Set(dates).size !== dates.length) {
    return 'Only one interview can happen per day. Use a different date for each location.';
  }
  return null;
};

exports.validateCreateInterview = req => {
  const { company_id, country, slots, candidate_id, candidate_ids } = req.body || {};
  if (!company_id || !country || !Array.isArray(slots) || !slots.length) {
    return 'Company, country and at least one location/date are required';
  }
  if (hasInvalidId(candidate_id) || hasInvalidId(candidate_ids)) {
    return 'Invalid candidate_id';
  }
  return validateSlots(slots);
};

exports.validateUpdateInterview = req => {
  const { id, interview_id, company_id, country, title, slots, candidate_id, candidate_ids } = req.body || {};
  const targetId = req.params?.id ?? id ?? interview_id ?? req.query?.id;
  if (!Number.isInteger(Number(targetId)) || Number(targetId) <= 0) {
    return 'Valid interview id is required';
  }
  const hasAny = company_id !== undefined
    || country !== undefined
    || title !== undefined
    || slots !== undefined
    || candidate_id !== undefined
    || candidate_ids !== undefined;
  if (!hasAny) {
    return 'Provide at least one field to update';
  }
  if (company_id !== undefined && (!Number.isInteger(Number(company_id)) || Number(company_id) <= 0)) {
    return 'Invalid company_id';
  }
  if (country !== undefined && !String(country).trim()) {
    return 'Valid country is required';
  }
  if (hasInvalidId(candidate_id) || hasInvalidId(candidate_ids)) {
    return 'Invalid candidate_id';
  }
  if (slots !== undefined) {
    if (!Array.isArray(slots) || !slots.length) {
      return 'At least one location/date slot is required';
    }
    return validateSlots(slots);
  }
  return null;
};

exports.validateBulkUpdateAttemptStatus = req => {
  const raw = Array.isArray(req.body) ? req.body : req.body?.attempts;
  if (!Array.isArray(raw) || !raw.length) {
    return 'attempts array is required';
  }
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] || {};
    const id = item.id ?? item.attempt_id;
    const hasStatus = item.status !== undefined && item.status !== null && String(item.status).trim() !== '';
    const hasOfferAccepted = item.offer_accepted !== undefined;
    const hasRemarks = item.remarks !== undefined;
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return `Valid attempt id is required at item ${i + 1}`;
    }
    if (!hasStatus && !hasOfferAccepted && !hasRemarks) {
      return `Provide status, offer_accepted, or remarks at item ${i + 1}`;
    }
    if (hasStatus) {
      const status = String(item.status).trim().toUpperCase();
      if (!ATTEMPT_STATUSES.includes(status)) {
        return `Invalid status at item ${i + 1}. Allowed: ${ATTEMPT_STATUSES.join(', ')}`;
      }
    }
  }
  return null;
};
