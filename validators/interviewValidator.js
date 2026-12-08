const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v);

exports.validateCreateInterview = req => {
  const { company_id, country, slots } = req.body || {};
  if (!company_id || !country || !Array.isArray(slots) || !slots.length) {
    return 'Company, country and at least one location/date are required';
  }
  const clean = slots.map(s => ({
    location: String(s.location || '').trim(),
    date: String(s.interview_date || '').split('T')[0],
  }));
  if (clean.some(s => !s.location || !isDay(s.date))) {
    return 'Every row needs a location and a valid date';
  }
  const dates = clean.map(s => s.date);
  if (new Set(dates).size !== dates.length) {
    return 'Only one interview can happen per day. Use a different date for each location.';
  }
  return null;
};
