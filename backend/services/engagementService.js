
const db = require('../config/db');

async function addComment({ opportunityId, userId, commentText, parentCommentId = null }) {
    if (!opportunityId || !userId || !commentText?.trim()) {
        throw new Error('Opportunity, user and comment text are required.');
    }

    if (parentCommentId) {
        const [parent] = await db.query(
            `SELECT comment_id, opportunity_id
             FROM comments
             WHERE comment_id = ?`,
            [parentCommentId]
        );

        if (!parent.length || Number(parent[0].opportunity_id) !== Number(opportunityId)) {
            throw new Error('The parent comment does not belong to this opportunity.');
        }
    }

    const [result] = await db.query(
        `INSERT INTO comments
            (opportunity_id, user_id, parent_comment_id, comment_text)
         VALUES (?, ?, ?, ?)`,
        [opportunityId, userId, parentCommentId, commentText.trim()]
    );

    return result.insertId;
}

async function getOpportunityComments(opportunityId, limit = 50, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [comments] = await db.query(
        `SELECT
            c.comment_id,
            c.opportunity_id,
            c.user_id,
            c.parent_comment_id,
            c.comment_text,
            c.moderation_status,
            c.created_at,
            c.updated_at,
            u.full_name,
            u.email
         FROM comments c
         JOIN users u ON u.user_id = c.user_id
         WHERE c.opportunity_id = ?
         ORDER BY c.created_at ASC
         LIMIT ? OFFSET ?`,
        [opportunityId, safeLimit, safeOffset]
    );

    return comments;
}

async function updateComment({ commentId, userId, commentText }) {
    if (!commentText?.trim()) {
        throw new Error('Comment text is required.');
    }

    const [result] = await db.query(
        `UPDATE comments
         SET comment_text = ?, updated_at = NOW()
         WHERE comment_id = ? AND user_id = ?`,
        [commentText.trim(), commentId, userId]
    );

    if (!result.affectedRows) {
        throw new Error('Comment not found or you are not allowed to edit it.');
    }

    return true;
}

async function deleteComment({ commentId, userId }) {
    const [result] = await db.query(
        `DELETE FROM comments
         WHERE comment_id = ? AND user_id = ?`,
        [commentId, userId]
    );

    if (!result.affectedRows) {
        throw new Error('Comment not found or you are not allowed to delete it.');
    }

    return true;
}

async function reactToComment({ commentId, userId, reactionType }) {
    if (!commentId || !userId || !reactionType?.trim()) {
        throw new Error('Comment, user and reaction type are required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [comment] = await connection.query(
            'SELECT comment_id FROM comments WHERE comment_id = ?',
            [commentId]
        );

        if (!comment.length) {
            throw new Error('Comment not found.');
        }

        const [existing] = await connection.query(
            `SELECT reaction_id
             FROM comment_reactions
             WHERE comment_id = ? AND user_id = ?`,
            [commentId, userId]
        );

        if (existing.length) {
            await connection.query(
                `UPDATE comment_reactions
                 SET reaction_type = ?
                 WHERE reaction_id = ?`,
                [reactionType.trim(), existing[0].reaction_id]
            );
        } else {
            await connection.query(
                `INSERT INTO comment_reactions
                    (comment_id, user_id, reaction_type)
                 VALUES (?, ?, ?)`,
                [commentId, userId, reactionType.trim()]
            );
        }

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function removeCommentReaction({ commentId, userId }) {
    await db.query(
        `DELETE FROM comment_reactions
         WHERE comment_id = ? AND user_id = ?`,
        [commentId, userId]
    );

    return true;
}

async function followUser({ followerUserId, followedUserId }) {
    if (!followerUserId || !followedUserId) {
        throw new Error('Both user IDs are required.');
    }

    if (Number(followerUserId) === Number(followedUserId)) {
        throw new Error('You cannot follow your own account.');
    }

    const [user] = await db.query(
        'SELECT user_id FROM users WHERE user_id = ?',
        [followedUserId]
    );

    if (!user.length) {
        throw new Error('The user you want to follow does not exist.');
    }

    await db.query(
        `INSERT IGNORE INTO follows (follower_user_id, followed_user_id)
         VALUES (?, ?)`,
        [followerUserId, followedUserId]
    );

    return true;
}

async function unfollowUser({ followerUserId, followedUserId }) {
    await db.query(
        `DELETE FROM follows
         WHERE follower_user_id = ? AND followed_user_id = ?`,
        [followerUserId, followedUserId]
    );

    return true;
}

async function getFollowers(userId, limit = 50, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT u.user_id, u.full_name, u.email, f.created_at AS followed_at
         FROM follows f
         JOIN users u ON u.user_id = f.follower_user_id
         WHERE f.followed_user_id = ?
         ORDER BY f.created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function getFollowing(userId, limit = 50, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT u.user_id, u.full_name, u.email, f.created_at AS followed_at
         FROM follows f
         JOIN users u ON u.user_id = f.followed_user_id
         WHERE f.follower_user_id = ?
         ORDER BY f.created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

module.exports = {
    addComment,
    getOpportunityComments,
    updateComment,
    deleteComment,
    reactToComment,
    removeCommentReaction,
    followUser,
    unfollowUser,
    getFollowers,
    getFollowing
};
