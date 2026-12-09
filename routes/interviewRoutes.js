const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { validateCreateInterview } = require('../validators/interviewValidator');
const {
  getInterviews,
  getInterviewById,
  createInterview,
  assignCandidatesToInterview,
  updateInterviewAttempt,
  getCandidateInterviewHistory,
  deleteInterview,
} = require('../controllers/interviewController');

const router = express.Router();

router.get('/interviews', protect, getInterviews);
router.get('/interviews/:id', protect, getInterviewById);
router.post('/interviews/add', protect, validate(validateCreateInterview), createInterview);
router.post('/interviews/:id/candidates', protect, assignCandidatesToInterview);
router.put('/interviews/attempts/:attemptId', protect, updateInterviewAttempt);
router.get('/candidates/:candidateId/interviews', protect, getCandidateInterviewHistory);
router.delete('/interviews/:id', protect, deleteInterview);

module.exports = router;
