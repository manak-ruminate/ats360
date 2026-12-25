const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { candidateUpload, chunkUpload } = require('../../config/uploads');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateCandidate } = require('../../validators/candidateValidator');
const {
  getCandidates,
  getCandidatesView,
  getCandidateById,
  createCandidate,
  updateCandidateDocuments,
  deleteCandidate,
  uploadVideoChunk,
  completeVideoUpload,
  getVideoUploadStatus,
} = require('../../controllers/admin/candidateController');

const router = express.Router();

router.use(protect);
router.get('/', getCandidates);
router.get('/view', getCandidatesView);
router.get('/profile', getCandidateById);
router.get('/profile/:id', getCandidateById);
router.get('/upload-video/status', getVideoUploadStatus);
router.post('/upload-video/chunk', chunkUpload, uploadVideoChunk);
router.post('/upload-video/complete', completeVideoUpload);
router.post('/:id/upload-video/chunk', chunkUpload, uploadVideoChunk);
router.post('/:id/upload-video/complete', completeVideoUpload);
router.post('/add', candidateUpload, validate(validateCreateCandidate), createCandidate);
router.put('/update', candidateUpload, updateCandidateDocuments);
// router.put('/update/:id', candidateUpload, updateCandidateDocuments);
router.delete('/delete/:id', deleteCandidate);

module.exports = router;
