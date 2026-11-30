
const db = require('../config/db');
const crypto = require('crypto');
const { hashToken } = require('./tokenService');

const DEFAULT_SESSION_DAYS = 7;

/**
 * Generate a secure session token.
 */
function generateSessionToken() {
    return crypto.randomBytes(48).toString('hex');
}

/**
 * Create a new user session.
 */
async function createSession({
    userId,
    ipAddress = null,
    userAgent = null,
    sessionDays = DEFAULT_SESSION_DAYS
}) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    if (
        !Number.isInteger(sessionDays) ||
        sessionDays < 1 ||
        sessionDays > 90
    ) {
        throw new Error('Session duration must be between 1 and 90 days.');
    }

    const sessionToken = generateSessionToken();
    const sessionTokenHash = hashToken(sessionToken);

    const expiresAt = new Date(
        Date.now() + sessionDays * 24 * 60 * 60 * 1000
    );

    const [result] = await db.query(
        `INSERT INTO user_sessions (
            user_id,
            session_token_hash,
            ip_address,
            user_agent,
            expires_at
        ) VALUES (?, ?, ?, ?, ?)`,
        [
            userId,
            sessionTokenHash,
            ipAddress,
            userAgent,
            expiresAt
        ]
    );

    return {
        sessionId: result.insertId,
        sessionToken,
        expiresAt
    };
}

/**
 * Validate a session token.
 */
async function validateSession(sessionToken) {
    if (
        typeof sessionToken !== 'string' ||
        !/^[a-f0-9]{96}$/i.test(sessionToken)
    ) {
        return null;
    }

    const sessionTokenHash = hashToken(sessionToken);

    const [sessions] = await db.query(
        `SELECT
            session_id,
            user_id,
            expires_at
         FROM user_sessions
         WHERE session_token_hash = ?
         AND expires_at > NOW()
         LIMIT 1`,
        [sessionTokenHash]
    );

    if (sessions.length === 0) {
        return null;
    }

    return sessions[0];
}

/**
 * Revoke a specific session.
 */
async function revokeSession(sessionId, userId) {
    if (!sessionId || !userId) {
        throw new Error('Session ID and user ID are required.');
    }

    const [result] = await db.query(
        `DELETE FROM user_sessions
         WHERE session_id = ?
         AND user_id = ?`,
        [sessionId, userId]
    );

    return {
        success: result.affectedRows > 0
    };
}

/**
 * Revoke a session using its token.
 */
async function revokeSessionByToken(sessionToken) {
    if (
        typeof sessionToken !== 'string' ||
        !/^[a-f0-9]{96}$/i.test(sessionToken)
    ) {
        return {
            success: false
        };
    }

    const sessionTokenHash = hashToken(sessionToken);

    const [result] = await db.query(
        `DELETE FROM user_sessions
         WHERE session_token_hash = ?`,
        [sessionTokenHash]
    );

    return {
        success: result.affectedRows > 0
    };
}

/**
 * Revoke all sessions belonging to a user.
 */
async function revokeAllUserSessions(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [result] = await db.query(
        `DELETE FROM user_sessions
         WHERE user_id = ?`,
        [userId]
    );

    return {
        success: true,
        revokedCount: result.affectedRows
    };
}

/**
 * Retrieve active sessions belonging to a user.
 */
async function getUserSessions(userId) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    const [sessions] = await db.query(
        `SELECT
            session_id,
            ip_address,
            user_agent,
            expires_at,
            created_at
         FROM user_sessions
         WHERE user_id = ?
         AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [userId]
    );

    return sessions;
}

/**
 * Remove expired sessions.
 */
async function deleteExpiredSessions() {
    const [result] = await db.query(
        `DELETE FROM user_sessions
         WHERE expires_at <= NOW()`
    );

    return {
        success: true,
        deletedCount: result.affectedRows
    };
}

module.exports = {
    createSession,
    validateSession,
    revokeSession,
    revokeSessionByToken,
    revokeAllUserSessions,
    getUserSessions,
    deleteExpiredSessions
};
