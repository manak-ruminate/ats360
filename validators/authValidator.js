const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.validateLogin = req => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return 'Email and password are required';
  }
  return null;
};

exports.validateChangePassword = req => {
  const b = req.body || {};
  const oldPassword = b.old_password ?? b.current_password ?? b.password;
  const newPassword = b.new_password;
  const confirmPassword = b.confirm_password;

  if (!oldPassword || !String(oldPassword).trim()) {
    return 'Current password is required';
  }
  if (!newPassword || String(newPassword).length < 6) {
    return 'New password must be at least 6 characters';
  }
  if (confirmPassword !== undefined && String(confirmPassword) !== String(newPassword)) {
    return 'New password and confirm password do not match';
  }
  return null;
};

exports.validateForgotPassword = req => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    return 'Valid email is required';
  }
  return null;
};

exports.validateVerifyOtp = req => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const otp = String(req.body?.otp || '').trim();
  if (!email || !EMAIL_RE.test(email)) {
    return 'Valid email is required';
  }
  if (!otp) {
    return 'OTP is required';
  }
  return null;
};

exports.validateResetPassword = req => {
  const b = req.body || {};
  const resetToken = String(b.reset_token ?? b.token ?? '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const otp = String(b.otp || '').trim();
  const newPassword = b.new_password ?? b.password;
  const confirmPassword = b.confirm_password;

  if (!resetToken && (!email || !EMAIL_RE.test(email) || !otp)) {
    return 'Provide reset_token or valid email and otp';
  }
  if (!newPassword || String(newPassword).length < 6) {
    return 'New password must be at least 6 characters';
  }
  if (confirmPassword !== undefined && String(confirmPassword) !== String(newPassword)) {
    return 'New password and confirm password do not match';
  }
  return null;
};
