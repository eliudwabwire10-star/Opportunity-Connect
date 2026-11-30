
const db = require('../config/db');
const emailService = require('./emailService');

/**
 * Create an in-app notification.
 */
async function createNotification({
    userId,
    title,
    message,
    notificationType,
    relatedOpportunityId = null
}) {
    if (!userId || !title || !message || !notificationType) {
        throw new Error('User, title, message and notification type are required.');
    }

    const [result] = await db.query(
        `INSERT INTO notifications (
            user_id,
            title,
            message,
            notification_type,
            related_opportunity_id,
            is_read,
            created_at
        ) VALUES (?, ?, ?, ?, ?, 0, NOW())`,
        [
            userId,
            title,
            message,
            notificationType,
            relatedOpportunityId
        ]
    );

    return {
        notificationId: result.insertId,
        userId,
        title,
        message,
        notificationType,
        relatedOpportunityId,
        isRead: false
    };
}

/**
 * Create an in-app notification and optionally send an email.
 */
async function createNotificationWithEmail({
    userId,
    title,
    message,
    notificationType,
    relatedOpportunityId = null,
    email = null
}) {
    const notification = await createNotification({
        userId,
        title,
        message,
        notificationType,
        relatedOpportunityId
    });

    let emailResult = null;

    if (email && email.address) {
        try {
            emailResult = await emailService.sendNotificationEmail({
                to: email.address,
                name: email.name || 'User',
                subject: title,
                message
            });
        } catch (error) {
            console.error('Notification email delivery failed:', error.message);

            emailResult = {
                success: false,
                message: 'Email delivery failed.'
            };
        }
    }

    return {
        notification,
        emailResult
    };
}

/**
 * Retrieve notifications belonging to a user.
 */
async function getUserNotifications({
    userId,
    page = 1,
    limit = 20,
    unreadOnly = false
}) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    page = Math.max(1, Number.parseInt(page, 10) || 1);
    limit = Math.min(
        100,
        Math.max(1, Number.parseInt(limit, 10) || 20)
    );

    const offset = (page - 1) * limit;

    const conditions = ['user_id = ?'];
    const params = [userId];

    if (unreadOnly === true || unreadOnly === 'true') {
        conditions.push('is_read = 0');
    }

    const whereClause = conditions.join(' AND ');

    const [notifications] = await db.query(
        `SELECT
            notification_id,
            user_id,
            title,
            message,
            notification_type,
            related_opportunity_id,
            is_read,
            created_at
         FROM notifications
         WHERE ${whereClause}
         ORDER BY created_at DESC, notification_id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countResult] = await db.query(
        `SELECT
            COUNT(*) AS total
         FROM notifications
         WHERE ${whereClause}`,
        params
    );

    return {
        notifications,
        pagination: {
            page,
            limit,
            total: Number(countResult[0].total),
            totalPages: Math.ceil(
                Number(countResult[0].total) / limit
            )
        }
    };
}

/**
 * Count unread notifications for a user.
 */
async function getUnreadNotificationCount(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `SELECT COUNT(*) AS unread_count
         FROM notifications
         WHERE user_id = ?
         AND is_read = 0`,
        [userId]
    );

    return Number(result[0].unread_count);
}

/**
 * Mark one notification as read.
 */
async function markNotificationAsRead({
    notificationId,
    userId
}) {
    if (!notificationId || !userId) {
        throw new Error('Notification ID and user ID are required.');
    }

    const [result] = await db.query(
        `UPDATE notifications
         SET is_read = 1
         WHERE notification_id = ?
         AND user_id = ?`,
        [notificationId, userId]
    );

    return {
        success: result.affectedRows > 0,
        message: result.affectedRows > 0
            ? 'Notification marked as read.'
            : 'Notification not found.'
    };
}

/**
 * Mark all notifications as read.
 */
async function markAllNotificationsAsRead(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `UPDATE notifications
         SET is_read = 1
         WHERE user_id = ?
         AND is_read = 0`,
        [userId]
    );

    return {
        success: true,
        updatedCount: result.affectedRows
    };
}

/**
 * Delete one notification belonging to a user.
 */
async function deleteNotification({
    notificationId,
    userId
}) {
    if (!notificationId || !userId) {
        throw new Error('Notification ID and user ID are required.');
    }

    const [result] = await db.query(
        `DELETE FROM notifications
         WHERE notification_id = ?
         AND user_id = ?`,
        [notificationId, userId]
    );

    return {
        success: result.affectedRows > 0,
        message: result.affectedRows > 0
            ? 'Notification deleted successfully.'
            : 'Notification not found.'
    };
}

/**
 * Delete all notifications belonging to a user.
 */
async function deleteAllNotifications(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `DELETE FROM notifications
         WHERE user_id = ?`,
        [userId]
    );

    return {
        success: true,
        deletedCount: result.affectedRows
    };
}

module.exports = {
    createNotification,
    createNotificationWithEmail,
    getUserNotifications,
    getUnreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    deleteAllNotifications
};
