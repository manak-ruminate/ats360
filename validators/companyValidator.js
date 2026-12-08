exports.validateCreateCompany = req => {
  const { name } = req.body || {};
  if (!name) {
    return 'Company name is required';
  }
  return null;
};
