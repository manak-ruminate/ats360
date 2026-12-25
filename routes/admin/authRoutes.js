const express = require('express');
const { login } = require('../../controllers/admin/authController');
const { validate } = require('../../middleware/validateMiddleware');
const { validateLogin } = require('../../validators/authValidator');

const router = express.Router();

router.post('/login', validate(validateLogin), login);

module.exports = router;
