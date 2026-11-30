
const db = require('../config/db');

async function recordView(opportunityId, userId = null, ipAddress = null) {
    const [opportunities] = await db.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publication_status = 'published'
         LIMIT 1`,
        [opportunityId]
    );

    if (!opportunities.length) {
        throw new Error('Published opportunity not found.');
    }

    await db.query(
        `INSERT INTO opportunity_views
            (opportunity_id, user_id, ip_address, viewed_at)
         VALUES (?, ?, ?, NOW())`,
        [opportunityId, userId, ipAddress]
    );

    return { success: true };
}

async function likeOpportunity(opportunityId, userId) {
    const [opportunities] = await db.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publication_status = 'published'
         LIMIT 1`,
        [opportunityId]
    );

    if (!opportunities.length) {
        throw new Error('Published opportunity not found.');
    }

    const [existing] = await db.query(
        `SELECT like_id
         FROM opportunity_likes
         WHERE opportunity_id = ?
           AND user_id = ?
         LIMIT 1`,
        [opportunityId, userId]
    );

    if (existing.length) {
        return {
            liked: true,
            message: 'You have already liked this opportunity.'
        };
    }

    await db.query(
        `INSERT INTO opportunity_likes
            (opportunity_id, user_id, created_at)
         VALUES (?, ?, NOW())`,
        [opportunityId, userId]
    );

    return {
        liked: true,
        message: 'Opportunity liked successfully.'
    };
}

async function unlikeOpportunity(opportunityId, userId) {
    await db.query(
        `DELETE FROM opportunity_likes
         WHERE opportunity_id = ?
           AND user_id = ?`,
        [opportunityId, userId]
    );

    return { liked: false };
}

async function saveOpportunity(opportunityId, userId) {
    const [opportunities] = await db.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publication_status = 'published'
         LIMIT 1`,
        [opportunityId]
    );

    if (!opportunities.length) {
        throw new Error('Published opportunity not found.');
    }

    await db.query(
        `INSERT IGNORE INTO saved_opportunities
            (user_id, opportunity_id, saved_at)
         VALUES (?, ?, NOW())`,
        [userId, opportunityId]
    );

    return { saved: true };
}

async function unsaveOpportunity(opportunityId, userId) {
    await db.query(
        `DELETE FROM saved_opportunities
         WHERE user_id = ?
           AND opportunity_id = ?`,
        [userId, opportunityId]
    );

    return { saved: false };
}

async function getSavedOpportunities(userId, { limit = 20, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            o.opportunity_id,
            o.title,
            o.slug,
            o.opportunity_type,
            o.summary,
            o.application_deadline,
            o.country,
            o.publication_status,
            so.saved_at,
            c.category_name,
            s.sector_name,
            org.organisation_name
         FROM saved_opportunities so
         INNER JOIN opportunities o
            ON o.opportunity_id = so.opportunity_id
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN organisations org
            ON org.organisation_id = o.organisation_id
         WHERE so.user_id = ?
         ORDER BY so.saved_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function recordShare(opportunityId, userId, platform) {
    if (!platform || !String(platform).trim()) {
        throw new Error('Sharing platform is required.');
    }

    const [opportunities] = await db.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publication_status = 'published'
         LIMIT 1`,
        [opportunityId]
    );

    if (!opportunities.length) {
        throw new Error('Published opportunity not found.');
    }

    const [result] = await db.query(
        `INSERT INTO opportunity_shares
            (opportunity_id, user_id, platform, shared_at)
         VALUES (?, ?, ?, NOW())`,
        [opportunityId, userId, String(platform).trim()]
    );

    return {
        shareId: result.insertId,
        success: true
    };
}

async function getInteractionCounts(opportunityId) {
    const [rows] = await db.query(
        `SELECT
            (SELECT COUNT(*) FROM opportunity_views
             WHERE opportunity_id = ?) AS views,
            (SELECT COUNT(*) FROM opportunity_likes
             WHERE opportunity_id = ?) AS likes,
            (SELECT COUNT(*) FROM opportunity_shares
             WHERE opportunity_id = ?) AS shares,
            (SELECT COUNT(*) FROM saved_opportunities
             WHERE opportunity_id = ?) AS saves`,
        [opportunityId, opportunityId, opportunityId, opportunityId]
    );

    return rows[0];
}

module.exports = {
    recordView,
    likeOpportunity,
    unlikeOpportunity,
    saveOpportunity,
    unsaveOpportunity,
    getSavedOpportunities,
    recordShare,
    getInteractionCounts
};
