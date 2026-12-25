const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const {
  getCandidateView,
  getAgentView,
  getCompanyView,
  getInterviewView,
} = require('../../controllers/admin/viewController');

const router = express.Router();

router.use(protect);
router.get('/candidate/:id', getCandidateView);
router.get('/agent/:id', getAgentView);
router.get('/company/:id', getCompanyView);
router.get('/interview/:id', getInterviewView);

module.exports = router;
