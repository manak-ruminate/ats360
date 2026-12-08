const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { validateDownloadBundle } = require('../validators/bundleValidator');
const { listBundle, downloadBundle } = require('../controllers/documentBundleController');

const router = express.Router();

router.use(protect);
router.get('/:id/bundle', listBundle);
router.post('/:id/bundle/pdf', validate(validateDownloadBundle), downloadBundle);

module.exports = router;
