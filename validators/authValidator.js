exports.validateLogin = req => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return 'Email and password are required';
  }
  return null;
};
