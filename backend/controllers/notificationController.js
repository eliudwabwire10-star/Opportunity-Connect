const service = require('../services/notificationService');
const preferenceService = require('../services/notificationPreferenceService');

async function getNotifications(req, res, next) {
    try {
        const notifications = await service.getUserNotifications({
            userId: req.user.userId,
            page: Number(req.query.page) || 1,
            limit: Number(req.query.limit) || 20,
            unreadOnly: req.query.unreadOnly === 'true'
        });
        res.json({ success: true, notifications });
    } catch (error) { next(error); }
}

async function getUnreadCount(req, res, next) {
    try {
        const count = await service.getUnreadNotificationCount(req.user.userId);
        res.json({ success: true, count });
    } catch (error) { next(error); }
}

async function markAsRead(req, res, next) {
    try {
        const result = await service.markNotificationAsRead({
            notificationId: req.params.notificationId,
            userId: req.user.userId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function markAllAsRead(req, res, next) {
    try {
        const result = await service.markAllNotificationsAsRead(req.user.userId);
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function deleteNotification(req, res, next) {
    try {
        const result = await service.deleteNotification({
            notificationId: req.params.notificationId,
            userId: req.user.userId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function deleteAllNotifications(req, res, next) {
    try {
        const result = await service.deleteAllNotifications(req.user.userId);
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getPreferences(req, res, next) {
    try {
        const preferences = await preferenceService.getNotificationPreferences(req.user.userId);
        res.json({ success: true, preferences });
    } catch (error) { next(error); }
}

async function updatePreferences(req, res, next) {
    try {
        const preferences = await preferenceService.updateNotificationPreferences(
            req.user.userId, req.body
        );
        res.json({ success: true, preferences });
    } catch (error) { next(error); }
}

async function resetPreferences(req, res, next) {
    try {
        const preferences = await preferenceService.resetNotificationPreferences(req.user.userId);
        res.json({ success: true, preferences });
    } catch (error) { next(error); }
}

module.exports = {
    getNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
    getPreferences,
    updatePreferences,
    resetPreferences
};
