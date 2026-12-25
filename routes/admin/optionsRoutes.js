const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { getOptions, createOption } = require('../../controllers/admin/optionsController');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateOption } = require('../../validators/optionsValidator');

const router = express.Router();

router.use(protect);
router.get('/', getOptions);
router.post('/add', validate(validateCreateOption), createOption);

module.exports = router;
