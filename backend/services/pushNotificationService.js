
const db = require('../config/db');

async function savePushSubscription({ userId, endpoint, p256dhKey, authKey }) {
    if (!userId || !endpoint || !p256dhKey || !authKey) {
        throw new Error('User ID and all push subscription details are required.');
    }

    await db.query(
        `INSERT INTO push_subscriptions
            (user_id, endpoint, p256dh_key, auth_key)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            user_id = VALUES(user_id),
            p256dh_key = VALUES(p256dh_key),
            auth_key = VALUES(auth_key)`,
        [userId, endpoint, p256dhKey, authKey]
    );

    return true;
}

async function getUserPushSubscriptions(userId) {
    const [rows] = await db.query(
        `SELECT push_id, endpoint, p256dh_key, auth_key, created_at
         FROM push_subscriptions
         WHERE user_id = ?
         ORDER BY created_at DESC`,
        [userId]
    );

    return rows;
}

async function removePushSubscription({ userId, endpoint }) {
    const [result] = await db.query(
        `DELETE FROM push_subscriptions
         WHERE user_id = ? AND endpoint = ?`,
        [userId, endpoint]
    );

    return result.affectedRows > 0;
}

async function removePushSubscriptionById({ userId, pushId }) {
    const [result] = await db.query(
        `DELETE FROM push_subscriptions
         WHERE user_id = ? AND push_id = ?`,
        [userId, pushId]
    );

    return result.affectedRows > 0;
}

module.exports = {
    savePushSubscription,
    getUserPushSubscriptions,
    removePushSubscription,
    removePushSubscriptionById
};
