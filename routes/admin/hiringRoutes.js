const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { hiringUpload } = require('../../config/uploads');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateHiring } = require('../../validators/hiringValidator');
const {
  getCandidateHirings,
  createCandidateHiring,
  updateCandidateHiring,
} = require('../../controllers/admin/hiringController');

const router = express.Router();

router.get('/candidates/:candidateId/hirings', protect, getCandidateHirings);
router.post('/candidates/hirings', protect, hiringUpload, validate(validateCreateHiring), createCandidateHiring);
router.post('/candidates/:candidateId/hirings', protect, hiringUpload, validate(validateCreateHiring), createCandidateHiring);
router.post('/candidates/hirig-process/:candidateId', protect, hiringUpload, validate(validateCreateHiring), createCandidateHiring);
router.post('/candidates/hiring-process/:candidateId', protect, hiringUpload, validate(validateCreateHiring), createCandidateHiring);
router.put('/hirings/update', protect, hiringUpload, updateCandidateHiring);
router.put('/hirings', protect, hiringUpload, updateCandidateHiring);
router.put('/hirings/:hiringId', protect, hiringUpload, updateCandidateHiring);

module.exports = router;
