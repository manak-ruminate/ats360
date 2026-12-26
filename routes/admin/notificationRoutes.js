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
router.post('/read-all', markAllNotificationsRead);
router.put('/read-all', markAllNotificationsRead);
router.post('/read', markNotificationRead);
router.put('/read', markNotificationRead);
router.post('/read/:id', markNotificationRead);
router.put('/read/:id', markNotificationRead);
router.post('/:id/read', markNotificationRead);
router.put('/:id/read', markNotificationRead);

module.exports = router;
