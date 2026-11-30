
const db = require('../config/db');

async function createPublisherProfile({
    userId,
    publisherType,
    organisationId = null,
    displayName,
    description = null
}) {
    if (!userId || !publisherType || !displayName) {
        throw new Error('User, publisher type and display name are required.');
    }

    if (organisationId) {
        const [membership] = await db.query(
            `SELECT organisation_member_id
             FROM organisation_members
             WHERE organisation_id = ?
               AND user_id = ?
               AND membership_status = 'active'
             LIMIT 1`,
            [organisationId, userId]
        );

        if (membership.length === 0) {
            throw new Error('You must belong to the organisation to create its publisher profile.');
        }
    }

    const [existing] = await db.query(
        `SELECT publisher_profile_id
         FROM publisher_profiles
         WHERE user_id = ?
         LIMIT 1`,
        [userId]
    );

    if (existing.length > 0) {
        throw new Error('This user already has a publisher profile.');
    }

    const [result] = await db.query(
        `INSERT INTO publisher_profiles
            (
                user_id,
                publisher_type,
                organisation_id,
                display_name,
                description,
                verification_status,
                created_at
            )
         VALUES (?, ?, ?, ?, ?, 'pending', NOW())`,
        [
            userId,
            publisherType,
            organisationId,
            displayName.trim(),
            description
        ]
    );

    return getPublisherProfile(result.insertId);
}

async function getPublisherProfile(publisherProfileId) {
    const [rows] = await db.query(
        `SELECT
            pp.*,
            u.full_name,
            u.email,
            o.organisation_name
         FROM publisher_profiles pp
         INNER JOIN users u ON u.user_id = pp.user_id
         LEFT JOIN organisations o
            ON o.organisation_id = pp.organisation_id
         WHERE pp.publisher_profile_id = ?
         LIMIT 1`,
        [publisherProfileId]
    );

    return rows[0] || null;
}

async function getPublisherByUserId(userId) {
    const [rows] = await db.query(
        `SELECT publisher_profile_id
         FROM publisher_profiles
         WHERE user_id = ?
         LIMIT 1`,
        [userId]
    );

    if (rows.length === 0) {
        return null;
    }

    return getPublisherProfile(rows[0].publisher_profile_id);
}

async function updatePublisherProfile(userId, data) {
    const allowedFields = {
        displayName: 'display_name',
        description: 'description',
        publisherType: 'publisher_type'
    };

    const updates = [];
    const values = [];

    for (const [key, column] of Object.entries(allowedFields)) {
        if (data[key] !== undefined) {
            updates.push(`${column} = ?`);
            values.push(data[key]);
        }
    }

    if (updates.length === 0) {
        throw new Error('No publisher profile changes were provided.');
    }

    values.push(userId);

    const [result] = await db.query(
        `UPDATE publisher_profiles
         SET ${updates.join(', ')}
         WHERE user_id = ?`,
        values
    );

    if (result.affectedRows === 0) {
        throw new Error('Publisher profile not found.');
    }

    return getPublisherByUserId(userId);
}

async function listPublishers({
    search = '',
    verificationStatus = null,
    limit = 20,
    offset = 0
} = {}) {
    const conditions = [];
    const values = [];

    if (search) {
        conditions.push('(pp.display_name LIKE ? OR u.full_name LIKE ?)');
        const term = `%${search}%`;
        values.push(term, term);
    }

    if (verificationStatus) {
        conditions.push('pp.verification_status = ?');
        values.push(verificationStatus);
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            pp.*,
            u.full_name,
            u.email,
            o.organisation_name
         FROM publisher_profiles pp
         INNER JOIN users u ON u.user_id = pp.user_id
         LEFT JOIN organisations o
            ON o.organisation_id = pp.organisation_id
         ${where}
         ORDER BY pp.created_at DESC
         LIMIT ? OFFSET ?`,
        [...values, safeLimit, safeOffset]
    );

    return rows;
}

module.exports = {
    createPublisherProfile,
    getPublisherProfile,
    getPublisherByUserId,
    updatePublisherProfile,
    listPublishers
};
