const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { candidateUpload } = require('../config/uploads');
const { validate } = require('../middleware/validateMiddleware');
const { validateCreateCandidate } = require('../validators/candidateValidator');
const {
  getCandidates,
  getCandidatesView,
  getCandidateById,
  createCandidate,
  updateCandidateDocuments,
  deleteCandidate,
} = require('../controllers/candidateController');

const router = express.Router();

router.use(protect);
router.get('/', getCandidates);
router.get('/view', getCandidatesView);
router.get('/profile/:id', getCandidateById);
router.post('/add', candidateUpload, validate(validateCreateCandidate), createCandidate);
router.put('/update/:id', candidateUpload, updateCandidateDocuments);
router.delete('/delete/:id', deleteCandidate);

module.exports = router;
