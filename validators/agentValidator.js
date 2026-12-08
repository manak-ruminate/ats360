exports.validateCreateAgent = req => {
  const { name, phone } = req.body || {};
  if (!name || !phone) {
    return 'Agent name and phone are required';
  }
  return null;
};
