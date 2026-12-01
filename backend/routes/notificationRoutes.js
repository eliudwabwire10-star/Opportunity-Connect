
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const notificationController = require('../controllers/notificationController');

router.use(authenticateUser);

router.get('/', notificationController.getNotifications);
router.get('/unread-count', notificationController.getUnreadCount);

router.patch('/:notificationId/read', notificationController.markAsRead);
router.patch('/read-all', notificationController.markAllAsRead);

router.delete('/:notificationId', notificationController.deleteNotification);
router.delete('/', notificationController.deleteAllNotifications);

router.get('/preferences', notificationController.getPreferences);
router.patch('/preferences', notificationController.updatePreferences);
router.post('/preferences/reset', notificationController.resetPreferences);

module.exports = router;
