const express = require('express');

const authRoutes = require('./authRoutes');
const optionsRoutes = require('./optionsRoutes');
const agentRoutes = require('./agentRoutes');
const companyRoutes = require('./companyRoutes');
const candidateRoutes = require('./candidateRoutes');
const profileRoutes = require('./profileRoutes');
const interviewRoutes = require('./interviewRoutes');
const hiringRoutes = require('./hiringRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const notificationRoutes = require('./notificationRoutes');
const searchRoutes = require('./searchRoutes');
const viewRoutes = require('./viewRoutes');
const bundleRoutes = require('./bundleRoutes');
const permissionRoutes = require('./permissionRoutes');
const { protect } = require('../middleware/authMiddleware');
const { getCandidatesView } = require('../controllers/candidateController');
const { getAppPermissions } = require('../controllers/permissionController');
const { getAppProfile } = require('../controllers/authController');
const {
  getAgentCandidates,
  getAgentCandidateById,
  getAppAgentDashboard,
} = require('../controllers/agentController');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    success: true,
    service: 'Candidate360 API',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/options', optionsRoutes);
router.use('/agents', agentRoutes);
router.get('/agent/dashboard', protect, getAppAgentDashboard);
router.get('/agent/candidates', protect, getAgentCandidates);
router.get('/agent/candidates/:id', protect, getAgentCandidateById);
router.use('/companies', companyRoutes);
router.use('/candidates', candidateRoutes);
router.use('/candidates', bundleRoutes);
router.get('/candidate/view', protect, getCandidatesView);
router.use('/', profileRoutes);
router.use('/', interviewRoutes);
router.use('/', hiringRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationRoutes);
router.use('/search', searchRoutes);
router.use('/view', viewRoutes);
router.use('/permissions', permissionRoutes);
router.use('/admin/permissions', permissionRoutes);
router.get('/app/permissions', protect, getAppPermissions);
router.get('/app/profile', protect, getAppProfile);

module.exports = router;
