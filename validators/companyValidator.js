exports.validateCreateCompany = req => {
  const { name } = req.body || {};
  if (!name || !String(name).trim()) {
    return 'Company name is required';
  }
  return null;
};
