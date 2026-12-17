exports.validateCreateCompany = req => {
  const { name, email } = req.body || {};
  if (!name) {
    return 'Company name is required';
  }
  if (!email || !String(email).trim()) {
    return 'Email is required';
  }
  return null;
};
