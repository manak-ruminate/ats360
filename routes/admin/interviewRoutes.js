const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateInterview, validateUpdateInterview, validateBulkUpdateAttemptStatus } = require('../../validators/interviewValidator');
const {
  getInterviews,
  getInterviewOptions,
  getInterviewSlotCandidates,
  updateInterviewSlotCandidate,
  getInterviewById,
  createInterview,
  updateInterview,
  assignCandidatesToInterview,
  updateInterviewAttempt,
  bulkUpdateInterviewAttempts,
  getCandidateInterviewHistory,
  deleteInterview,
} = require('../../controllers/admin/interviewController');

const router = express.Router();

router.get('/interviews', protect, getInterviews);
router.get('/interview-options', protect, getInterviewOptions);
router.get('/interviews/options', protect, getInterviewOptions);
router.get('/interview-slot-candidates', protect, getInterviewSlotCandidates);
router.post('/interview-slot-candidates', protect, updateInterviewSlotCandidate);
router.put('/interview-slot-candidates', protect, updateInterviewSlotCandidate);
router.get('/interviews/:id', protect, getInterviewById);
router.post('/interviews/add', protect, validate(validateCreateInterview), createInterview);
router.put('/interviews/update', protect, validate(validateUpdateInterview), updateInterview);
router.put('/interviews/:id', protect, validate(validateUpdateInterview), updateInterview);
router.post('/interviews/:id/candidates', protect, assignCandidatesToInterview);
router.put('/interviews/attempts/status', protect, validate(validateBulkUpdateAttemptStatus), bulkUpdateInterviewAttempts);
router.put('/interviews/attempts/update', protect, updateInterviewAttempt);
router.put('/interviews/attempts/:attemptId', protect, updateInterviewAttempt);
router.get('/candidates/:candidateId/interviews', protect, getCandidateInterviewHistory);
router.delete('/interviews/:id', protect, deleteInterview);

module.exports = router;
