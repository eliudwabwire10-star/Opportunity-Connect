
const db = require('../config/db');

/**
 * Record a user activity.
 */
async function logActivity({
    userId,
    activityType,
    description = null,
    relatedEntityType = null,
    relatedEntityId = null
}) {
    if (!userId || !activityType) {
        throw new Error('User ID and activity type are required.');
    }

    const [result] = await db.query(
        `INSERT INTO user_activity (
            user_id,
            activity_type,
            description,
            related_entity_type,
            related_entity_id
        ) VALUES (?, ?, ?, ?, ?)`,
        [
            userId,
            activityType,
            description,
            relatedEntityType,
            relatedEntityId
        ]
    );

    return {
        activityId: result.insertId,
        userId,
        activityType,
        description,
        relatedEntityType,
        relatedEntityId
    };
}

/**
 * Retrieve a user's activity history.
 */
async function getUserActivity({
    userId,
    page = 1,
    limit = 20,
    activityType = null
}) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    page = Math.max(1, parseInt(page, 10) || 1);
    limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const offset = (page - 1) * limit;

    const conditions = ['user_id = ?'];
    const params = [userId];

    if (activityType) {
        conditions.push('activity_type = ?');
        params.push(activityType);
    }

    const whereClause = conditions.join(' AND ');

    const [activities] = await db.query(
        `SELECT
            activity_id,
            user_id,
            activity_type,
            description,
            related_entity_type,
            related_entity_id,
            created_at
         FROM user_activity
         WHERE ${whereClause}
         ORDER BY created_at DESC, activity_id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countResult] = await db.query(
        `SELECT COUNT(*) AS total
         FROM user_activity
         WHERE ${whereClause}`,
        params
    );

    const total = Number(countResult[0].total);

    return {
        activities,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Retrieve recent platform activity.
 * Intended for authorised administrative use.
 */
async function getRecentPlatformActivity({
    page = 1,
    limit = 50,
    activityType = null
} = {}) {
    page = Math.max(1, parseInt(page, 10) || 1);
    limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (activityType) {
        conditions.push('ua.activity_type = ?');
        params.push(activityType);
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const [activities] = await db.query(
        `SELECT
            ua.activity_id,
            ua.user_id,
            u.full_name,
            u.email,
            ua.activity_type,
            ua.description,
            ua.related_entity_type,
            ua.related_entity_id,
            ua.created_at
         FROM user_activity ua
         INNER JOIN users u
            ON ua.user_id = u.user_id
         ${whereClause}
         ORDER BY ua.created_at DESC, ua.activity_id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countResult] = await db.query(
        `SELECT COUNT(*) AS total
         FROM user_activity ua
         ${whereClause}`,
        params
    );

    const total = Number(countResult[0].total);

    return {
        activities,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Count activities performed by a user.
 */
async function countUserActivities(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `SELECT COUNT(*) AS total
         FROM user_activity
         WHERE user_id = ?`,
        [userId]
    );

    return Number(result[0].total);
}

/**
 * Remove old activity records.
 * Intended for scheduled maintenance.
 */
async function deleteOldActivities(retentionDays = 365) {
    if (
        !Number.isInteger(retentionDays) ||
        retentionDays < 30
    ) {
        throw new Error('Retention period must be at least 30 days.');
    }

    const [result] = await db.query(
        `DELETE FROM user_activity
         WHERE created_at < DATE_SUB(
            NOW(),
            INTERVAL ? DAY
         )`,
        [retentionDays]
    );

    return {
        success: true,
        deletedCount: result.affectedRows
    };
}

module.exports = {
    logActivity,
    getUserActivity,
    getRecentPlatformActivity,
    countUserActivities,
    deleteOldActivities
};
