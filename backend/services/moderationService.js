
const db = require('../config/db');

async function recordModerationAction({
    moderatorUserId,
    targetType,
    targetId,
    actionType,
    reason
}) {
    if (!moderatorUserId || !targetType?.trim() || !targetId || !actionType?.trim()) {
        throw new Error('Moderator, target, and action details are required.');
    }

    const [result] = await db.query(
        `INSERT INTO moderation_actions
            (moderator_user_id, target_type, target_id, action_type, reason)
         VALUES (?, ?, ?, ?, ?)`,
        [
            moderatorUserId,
            targetType.trim(),
            targetId,
            actionType.trim(),
            reason?.trim() || null
        ]
    );

    return result.insertId;
}

async function flagContent({ targetType, targetId, flagReason }) {
    if (!targetType?.trim() || !targetId || !flagReason?.trim()) {
        throw new Error('Target type, target ID and flag reason are required.');
    }

    const [result] = await db.query(
        `INSERT INTO content_flags
            (target_type, target_id, flag_reason)
         VALUES (?, ?, ?)`,
        [targetType.trim(), targetId, flagReason.trim()]
    );

    return result.insertId;
}

async function updateContentFlag({ flagId, flagStatus }) {
    if (!flagId || !flagStatus?.trim()) {
        throw new Error('Flag ID and status are required.');
    }

    const [result] = await db.query(
        `UPDATE content_flags
         SET flag_status = ?
         WHERE flag_id = ?`,
        [flagStatus.trim(), flagId]
    );

    if (!result.affectedRows) {
        throw new Error('Content flag not found.');
    }

    return true;
}

async function getContentFlags({ limit = 50, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT *
         FROM content_flags
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        [safeLimit, safeOffset]
    );

    return rows;
}

async function getModerationHistory({ targetType, targetId }) {
    if (!targetType?.trim() || !targetId) {
        throw new Error('Target type and target ID are required.');
    }

    const [rows] = await db.query(
        `SELECT
            ma.*,
            u.full_name AS moderator_name
         FROM moderation_actions ma
         JOIN users u ON u.user_id = ma.moderator_user_id
         WHERE ma.target_type = ? AND ma.target_id = ?
         ORDER BY ma.created_at DESC`,
        [targetType.trim(), targetId]
    );

    return rows;
}

async function moderateComment({
    commentId,
    moderatorUserId,
    moderationStatus,
    reason
}) {
    if (!commentId || !moderatorUserId || !moderationStatus?.trim()) {
        throw new Error('Comment, moderator and moderation status are required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [comments] = await connection.query(
            `SELECT comment_id
             FROM comments
             WHERE comment_id = ?
             FOR UPDATE`,
            [commentId]
        );

        if (!comments.length) {
            throw new Error('Comment not found.');
        }

        await connection.query(
            `UPDATE comments
             SET moderation_status = ?
             WHERE comment_id = ?`,
            [moderationStatus.trim(), commentId]
        );

        await connection.query(
            `INSERT INTO moderation_actions
                (moderator_user_id, target_type, target_id, action_type, reason)
             VALUES (?, ?, ?, ?, ?)`,
            [
                moderatorUserId,
                'comment',
                commentId,
                moderationStatus.trim(),
                reason?.trim() || null
            ]
        );

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    recordModerationAction,
    flagContent,
    updateContentFlag,
    getContentFlags,
    getModerationHistory,
    moderateComment
};
