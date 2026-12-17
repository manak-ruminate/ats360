exports.validateCreateAgent = req => {
  const { name, phone, email } = req.body || {};
  if (!name || !phone) {
    return 'Agent name and phone are required';
  }
  if (!email || !String(email).trim()) {
    return 'Email is required';
  }
  return null;
};
