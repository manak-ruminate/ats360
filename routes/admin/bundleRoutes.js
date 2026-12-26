const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { validate } = require('../../middleware/validateMiddleware');
const { validateDownloadBundle, validateDownloadBundleZip, validateGenerateBundle } = require('../../validators/bundleValidator');
const { listBundle, downloadBundle, downloadBundleZip, generateBundlePdf } = require('../../controllers/admin/documentBundleController');

const router = express.Router();

router.use(protect);
router.get('/:id/bundle', listBundle);
router.post('/bundle/pdf-zip', validate(validateDownloadBundleZip), downloadBundleZip);
router.post('/:id/bundle/pdf-zip', validate(validateDownloadBundleZip), downloadBundleZip);
router.post('/:id/bundle/pdf', validate(validateDownloadBundle), downloadBundle);
router.get('/generate-pdf/:id', validate(validateGenerateBundle), generateBundlePdf);
router.post('/generate-pdf/:id', validate(validateGenerateBundle), generateBundlePdf);
// router.post('/:id/bundle/generate', validate(validateGenerateBundle), generateBundlePdf);

module.exports = router;
