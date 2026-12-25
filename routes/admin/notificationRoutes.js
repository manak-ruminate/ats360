const express = require('express');
const { protect, requireAdmin } = require('../../middleware/authMiddleware');
const {
  getNotifications,
  sendNotification,
  markNotificationRead,
  markAllNotificationsRead,
} = require('../../controllers/admin/notificationController');

const router = express.Router();

router.use(protect);
router.get('/', getNotifications);
router.post('/send', requireAdmin, sendNotification);
router.post('/read-all', requireAdmin, markAllNotificationsRead);
router.put('/read-all', requireAdmin, markAllNotificationsRead);
router.post('/read', requireAdmin, markNotificationRead);
router.put('/read', requireAdmin, markNotificationRead);
router.post('/read/:id', requireAdmin, markNotificationRead);
router.put('/read/:id', requireAdmin, markNotificationRead);
router.post('/:id/read', requireAdmin, markNotificationRead);
router.put('/:id/read', requireAdmin, markNotificationRead);

module.exports = router;
