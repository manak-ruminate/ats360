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
const adminRoutes = require('./adminRoutes');
const adminFolderRoutes = require('./admin');
const { protect, requireAdmin } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { validateUpdateDevice, validateUpdateLog } = require('../validators/deviceLogValidator');
const { getCandidatesView } = require('../controllers/candidateController');
const { getAppPermissions } = require('../controllers/permissionController');
const { getAppProfile } = require('../controllers/authController');
const { deactivateAllUsers, activateAllUsers } = require('../controllers/userController');
const {
  getDevices,
  getUserDevices,
  updateDevice,
  getLogInfo,
  updateLogInfo,
} = require('../controllers/deviceLogController');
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
router.use('/admin/notifications', notificationRoutes);
router.use('/search', searchRoutes);
router.use('/view', viewRoutes);
router.use('/admin/permissions', permissionRoutes);
router.use('/admin/users', adminRoutes);
router.post('/admin/deactivate-all', protect, requireAdmin, deactivateAllUsers);
router.put('/admin/deactivate-all', protect, requireAdmin, deactivateAllUsers);
router.post('/admin/activate-all', protect, requireAdmin, activateAllUsers);
router.put('/admin/activate-all', protect, requireAdmin, activateAllUsers);
router.get('/devices', protect, getDevices);
router.get('/devices/list', protect, getDevices);
router.get('/user/devices', protect, getUserDevices);
router.get('/user/devices/list', protect, getUserDevices);
router.get('/admin/devices', protect, requireAdmin, getDevices);
router.get('/admin/devices/list', protect, requireAdmin, getDevices);
router.post('/admin/devices/update', protect, requireAdmin, validate(validateUpdateDevice), updateDevice);
router.put('/admin/devices/update', protect, requireAdmin, validate(validateUpdateDevice), updateDevice);
router.post('/admin/devices/update/:id', protect, requireAdmin, validate(validateUpdateDevice), updateDevice);
router.put('/admin/devices/update/:id', protect, requireAdmin, validate(validateUpdateDevice), updateDevice);
router.put('/admin/devices/:id', protect, requireAdmin, validate(validateUpdateDevice), updateDevice);
router.get('/logs', protect, getLogInfo);
router.get('/logs/list', protect, getLogInfo);
router.get('/log-info', protect, getLogInfo);
router.get('/log-info/list', protect, getLogInfo);
router.get('/admin/logs', protect, requireAdmin, getLogInfo);
router.get('/admin/logs/list', protect, requireAdmin, getLogInfo);
router.post('/admin/logs/update', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/logs/update', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.post('/admin/logs/update/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/logs/update/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/logs/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.get('/admin/log-info', protect, requireAdmin, getLogInfo);
router.get('/admin/log-info/list', protect, requireAdmin, getLogInfo);
router.post('/admin/log-info/update', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/log-info/update', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.post('/admin/log-info/update/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/log-info/update/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.put('/admin/log-info/:id', protect, requireAdmin, validate(validateUpdateLog), updateLogInfo);
router.use('/permissions', permissionRoutes);
router.get('/app/permissions', protect, getAppPermissions);
router.get('/app/profile', protect, getAppProfile);
router.use('/admin', adminFolderRoutes);

module.exports = router;
