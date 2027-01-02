const express = require('express');
const {
  login,
  changePassword,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} = require('../../controllers/admin/authController');
const { protect } = require('../../middleware/authMiddleware');
const { validate } = require('../../middleware/validateMiddleware');
const {
  validateLogin,
  validateChangePassword,
  validateForgotPassword,
  validateVerifyOtp,
  validateResetPassword,
} = require('../../validators/authValidator');

const router = express.Router();

router.post('/login', validate(validateLogin), login);
router.post('/change-password', protect, validate(validateChangePassword), changePassword);
router.put('/change-password', protect, validate(validateChangePassword), changePassword);
router.post('/forgot-password', validate(validateForgotPassword), forgotPassword);
router.post('/forget-password', validate(validateForgotPassword), forgotPassword);
router.post('/verify-otp', validate(validateVerifyOtp), verifyResetOtp);
router.post('/reset-password', validate(validateResetPassword), resetPassword);
router.put('/reset-password', validate(validateResetPassword), resetPassword);

module.exports = router;
