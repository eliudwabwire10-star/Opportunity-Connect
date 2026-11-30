
const db = require('../config/db');
const emailService = require('./emailService');

async function createNotification({
    userId,
    title,
    message,
    notificationType,
    relatedOpportunityId = null,
    relatedEntityType = null,
    relatedEntityId = null
}) {
    if (!userId || !title || !message || !notificationType) {
        throw new Error('User, title, message and notification type are required.');
    }

    const entityType = relatedEntityType ||
        (relatedOpportunityId ? 'opportunity' : null);

    const entityId = relatedEntityId || relatedOpportunityId || null;

    const [result] = await db.query(
        `INSERT INTO notifications (
            user_id,
            title,
            message,
            notification_type,
            related_entity_type,
            related_entity_id,
            is_read,
            read_at,
            created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NOW())`,
        [
            userId,
            String(title).trim(),
            String(message).trim(),
            notificationType,
            entityType,
            entityId
        ]
    );

    return {
        notificationId: result.insertId,
        userId,
        title,
        message,
        notificationType,
        relatedEntityType: entityType,
        relatedEntityId: entityId,
        isRead: false
    };
}

async function createNotificationWithEmail({
    userId,
    title,
    message,
    notificationType,
    relatedOpportunityId = null,
    relatedEntityType = null,
    relatedEntityId = null,
    email = null
}) {
    const notification = await createNotification({
        userId,
        title,
        message,
        notificationType,
        relatedOpportunityId,
        relatedEntityType,
        relatedEntityId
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

async function getUserNotifications({
    userId,
    page = 1,
    limit = 20,
    unreadOnly = false
}) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
    const safeLimit = Math.min(
        100,
        Math.max(1, Number.parseInt(limit, 10) || 20)
    );
    const offset = (safePage - 1) * safeLimit;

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
            related_entity_type,
            related_entity_id,
            is_read,
            read_at,
            created_at
         FROM notifications
         WHERE ${whereClause}
         ORDER BY created_at DESC, notification_id DESC
         LIMIT ? OFFSET ?`,
        [...params, safeLimit, offset]
    );

    const [countResult] = await db.query(
        `SELECT COUNT(*) AS total
         FROM notifications
         WHERE ${whereClause}`,
        params
    );

    const total = Number(countResult[0].total);

    return {
        notifications,
        pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit)
        }
    };
}

async function getUnreadNotificationCount(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [rows] = await db.query(
        `SELECT COUNT(*) AS unread_count
         FROM notifications
         WHERE user_id = ?
           AND is_read = 0`,
        [userId]
    );

    return Number(rows[0].unread_count);
}

async function markNotificationAsRead({
    notificationId,
    userId
}) {
    if (!notificationId || !userId) {
        throw new Error('Notification ID and user ID are required.');
    }

    const [result] = await db.query(
        `UPDATE notifications
         SET is_read = 1,
             read_at = COALESCE(read_at, NOW())
         WHERE notification_id = ?
           AND user_id = ?
           AND is_read = 0`,
        [notificationId, userId]
    );

    if (result.affectedRows > 0) {
        return {
            success: true,
            message: 'Notification marked as read.'
        };
    }

    const [existing] = await db.query(
        `SELECT is_read
         FROM notifications
         WHERE notification_id = ?
           AND user_id = ?
         LIMIT 1`,
        [notificationId, userId]
    );

    if (!existing.length) {
        return {
            success: false,
            message: 'Notification not found.'
        };
    }

    return {
        success: true,
        message: 'Notification was already marked as read.'
    };
}

async function markAllNotificationsAsRead(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `UPDATE notifications
         SET is_read = 1,
             read_at = NOW()
         WHERE user_id = ?
           AND is_read = 0`,
        [userId]
    );

    return {
        success: true,
        updatedCount: result.affectedRows
    };
}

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
