const { nz } = require('../utils/sanitize');

exports.validateCreateCandidate = req => {
  const b = req.body || {};
  const fullName = nz(b.full_name) || nz(`${b.given_names || ''} ${b.surname || ''}`);
  if (!fullName || !nz(b.phone)) {
    return 'Name and phone number are required';
  }
  return null;
};
