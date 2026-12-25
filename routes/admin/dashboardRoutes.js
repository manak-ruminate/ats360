const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { getDashboardStats } = require('../../controllers/admin/dashboardController');
const { getAgentDashboard } = require('../../controllers/admin/agentController');

const router = express.Router();

router.use(protect);
router.get('/stats', getDashboardStats);
router.get('/agents', getAgentDashboard);
router.get('/agent/:id', getAgentDashboard);

module.exports = router;
