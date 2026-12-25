const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { agentUpload } = require('../../config/uploads');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateAgent } = require('../../validators/agentValidator');
const {
  getAgents,
  getAgentCandidates,
  getAgentDashboard,
  createAgent,
  updateAgent,
  deleteAgent,
} = require('../../controllers/admin/agentController');

const router = express.Router();

router.use(protect);
router.get('/', getAgents);
router.get('/candidates', getAgentCandidates);
// router.get('/:id/candidates', getAgentCandidates);
router.get('/dashboard', getAgentDashboard);
router.get('/dashboard/:id', getAgentDashboard);
// router.get('/:id/dashboard', getAgentDashboard);
router.post('/add', agentUpload, validate(validateCreateAgent), createAgent);
router.put('/update', agentUpload, updateAgent);
router.put('/update/:id', agentUpload, updateAgent);
router.delete('/delete/:id', deleteAgent);

module.exports = router;
