
const db = require('../config/db');

const DEFAULT_PREFERENCES = {
    email_notifications: true,
    platform_notifications: true,
    application_updates: true,
    opportunity_alerts: true,
    marketing_emails: false
};

/**
 * Retrieve notification preferences.
 */
async function getNotificationPreferences(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [rows] = await db.query(
        `SELECT
            preference_id,
            user_id,
            email_notifications,
            platform_notifications,
            application_updates,
            opportunity_alerts,
            marketing_emails,
            updated_at
         FROM notification_preferences
         WHERE user_id = ?`,
        [userId]
    );

    if (rows.length > 0) {
        return rows[0];
    }

    await db.query(
        `INSERT INTO notification_preferences (
            user_id,
            email_notifications,
            platform_notifications,
            application_updates,
            opportunity_alerts,
            marketing_emails
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
            userId,
            DEFAULT_PREFERENCES.email_notifications,
            DEFAULT_PREFERENCES.platform_notifications,
            DEFAULT_PREFERENCES.application_updates,
            DEFAULT_PREFERENCES.opportunity_alerts,
            DEFAULT_PREFERENCES.marketing_emails
        ]
    );

    const [created] = await db.query(
        `SELECT *
         FROM notification_preferences
         WHERE user_id = ?`,
        [userId]
    );

    return created[0];
}

/**
 * Update notification preferences.
 * Only supplied fields are changed.
 */
async function updateNotificationPreferences(userId, preferences) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    if (
        !preferences ||
        typeof preferences !== 'object' ||
        Array.isArray(preferences)
    ) {
        throw new Error('Valid notification preferences are required.');
    }

    const allowedFields = [
        'email_notifications',
        'platform_notifications',
        'application_updates',
        'opportunity_alerts',
        'marketing_emails'
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(preferences, field)) {
            if (typeof preferences[field] !== 'boolean') {
                throw new Error(`${field} must be true or false.`);
            }

            updates.push(`${field} = ?`);
            values.push(preferences[field]);
        }
    }

    if (updates.length === 0) {
        throw new Error('No valid preference fields were supplied.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        await connection.query(
            `INSERT INTO notification_preferences (user_id)
             VALUES (?)
             ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
            [userId]
        );

        await connection.query(
            `UPDATE notification_preferences
             SET ${updates.join(', ')}
             WHERE user_id = ?`,
            [...values, userId]
        );

        await connection.commit();

        return getNotificationPreferences(userId);
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

/**
 * Restore default notification preferences.
 */
async function resetNotificationPreferences(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    await db.query(
        `INSERT INTO notification_preferences (
            user_id,
            email_notifications,
            platform_notifications,
            application_updates,
            opportunity_alerts,
            marketing_emails
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            email_notifications = VALUES(email_notifications),
            platform_notifications = VALUES(platform_notifications),
            application_updates = VALUES(application_updates),
            opportunity_alerts = VALUES(opportunity_alerts),
            marketing_emails = VALUES(marketing_emails)`,
        [
            userId,
            DEFAULT_PREFERENCES.email_notifications,
            DEFAULT_PREFERENCES.platform_notifications,
            DEFAULT_PREFERENCES.application_updates,
            DEFAULT_PREFERENCES.opportunity_alerts,
            DEFAULT_PREFERENCES.marketing_emails
        ]
    );

    return getNotificationPreferences(userId);
}

module.exports = {
    DEFAULT_PREFERENCES,
    getNotificationPreferences,
    updateNotificationPreferences,
    resetNotificationPreferences
};
