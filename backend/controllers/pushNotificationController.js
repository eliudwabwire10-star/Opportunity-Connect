
const service = require('../services/pushNotificationService');

/**
 * POST /api/admin/notifications
 * Create an in-app notification for a user.
 */
async function createNotification(req, res, next) {
    try {
        const {
            userId,
            title,
            message,
            notificationType,
            relatedOpportunityId,
            relatedEntityType,
            relatedEntityId
        } = req.body;

        const notification = await service.createNotification({
            userId,
            title,
            message,
            notificationType,
            relatedOpportunityId: relatedOpportunityId || null,
            relatedEntityType: relatedEntityType || null,
            relatedEntityId: relatedEntityId || null
        });

        res.status(201).json({
            success: true,
            message: 'Notification created successfully.',
            notification
        });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/admin/notifications/with-email
 * Create an in-app notification and attempt email delivery.
 */
async function createNotificationWithEmail(req, res, next) {
    try {
        const {
            userId,
            title,
            message,
            notificationType,
            relatedOpportunityId,
            relatedEntityType,
            relatedEntityId,
            email
        } = req.body;

        const result = await service.createNotificationWithEmail({
            userId,
            title,
            message,
            notificationType,
            relatedOpportunityId: relatedOpportunityId || null,
            relatedEntityType: relatedEntityType || null,
            relatedEntityId: relatedEntityId || null,
            email: email || null
        });

        res.status(201).json({
            success: true,
            message: 'Notification processing completed.',
            ...result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createNotification,
    createNotificationWithEmail
};
