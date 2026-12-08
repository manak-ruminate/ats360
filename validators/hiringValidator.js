exports.validateCreateHiring = req => {
  const { interview_attempt_id, hiring_date } = req.body || {};
  if (!interview_attempt_id || !hiring_date) {
    return 'Selected interview round and hiring date are required';
  }
  return null;
};
