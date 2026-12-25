const notificationService = require('../../services/notificationService');
const asyncHandler = require('../../utils/asyncHandler');
const { toBool } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.getNotifications(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.sendNotification = asyncHandler(async (req, res) => {
  const result = await notificationService.sendSocketNotification(req.body);
  return sendSuccess(res, { message: 'Notification sent via socket', ...result });
});

exports.markNotificationRead = asyncHandler(async (req, res) => {
  if (toBool(req.body?.all) || toBool(req.body?.read_all) || Array.isArray(req.body?.notification_ids)) {
    const data = await notificationService.markAllNotificationsRead(req.user.id, req.body);
    return sendSuccess(res, { message: 'Notifications marked as read', data });
  }
  const notificationId =
    req.params.id ?? req.body?.notification_id ?? req.body?.id ?? req.query?.notification_id ?? req.query?.id;
  const data = await notificationService.markNotificationRead(req.user.id, notificationId);
  return sendSuccess(res, { message: 'Notification marked as read', data });
});

exports.markAllNotificationsRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAllNotificationsRead(req.user.id, req.body);
  return sendSuccess(res, { message: 'All notifications marked as read', data });
});
