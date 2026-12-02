
const db = require('../config/db');

async function searchOpportunities(filters = {}) {
    const {
        keyword = '',
        categoryId = null,
        sectorId = null,
        opportunityType = null,
        country = null,
        county = null,
        countyId = null,
        town = null,
        workArrangement = null,
        deadlineAfter = null,
        deadlineBefore = null,
        featured = null,
        limit = 20,
        offset = 0
    } = filters;

    const conditions = [
        "o.publication_status = 'published'",
        '(o.application_deadline IS NULL OR o.application_deadline >= CURDATE())'
    ];

    const values = [];

    if (keyword.trim()) {
        conditions.push(
            `(o.title LIKE ?
              OR o.summary LIKE ?
              OR d.full_description LIKE ?
              OR EXISTS (
                  SELECT 1
                  FROM opportunity_tags ot
                  INNER JOIN tags t ON t.tag_id = ot.tag_id
                  WHERE ot.opportunity_id = o.opportunity_id
                    AND t.tag_name LIKE ?
              ))`
        );

        const term = `%${keyword.trim()}%`;
        values.push(term, term, term, term);
    }

    if (categoryId) {
        conditions.push('o.category_id = ?');
        values.push(categoryId);
    }

    if (sectorId) {
        conditions.push('o.sector_id = ?');
        values.push(sectorId);
    }

    if (opportunityType) {
        conditions.push('o.opportunity_type = ?');
        values.push(opportunityType);
    }

    if (country) {
        conditions.push('o.country = ?');
        values.push(country);
    }

    if (countyId) {
        const safeCountyId = Number(countyId);
        if (!Number.isSafeInteger(safeCountyId) || safeCountyId < 1) {
            throw new Error('Select a valid county filter.');
        }

        conditions.push(
            `EXISTS (
                SELECT 1
                FROM opportunity_locations ol
                LEFT JOIN counties c ON c.county_name = ol.county
                WHERE ol.opportunity_id = o.opportunity_id
                  AND (c.county_id = ? OR ol.county = 'All Counties')
            )`
        );
        values.push(safeCountyId);
    }

    if (county) {
        conditions.push(
            `EXISTS (
                SELECT 1 FROM opportunity_locations ol
                WHERE ol.opportunity_id = o.opportunity_id
                  AND (ol.county = ? OR ol.county = 'All Counties')
            )`
        );
        values.push(String(county).trim());
    }

    if (town) {
        conditions.push(
            `EXISTS (
                SELECT 1 FROM opportunity_locations ol
                WHERE ol.opportunity_id = o.opportunity_id
                  AND ol.town = ?
            )`
        );
        values.push(town);
    }

    if (workArrangement) {
        conditions.push(
            `EXISTS (
                SELECT 1 FROM opportunity_locations ol
                WHERE ol.opportunity_id = o.opportunity_id
                  AND ol.work_arrangement = ?
            )`
        );
        values.push(workArrangement);
    }

    if (deadlineAfter) {
        conditions.push('o.application_deadline >= ?');
        values.push(deadlineAfter);
    }

    if (deadlineBefore) {
        conditions.push('o.application_deadline <= ?');
        values.push(deadlineBefore);
    }

    if (featured !== null && featured !== undefined) {
        conditions.push('o.is_featured = ?');
        values.push(featured ? 1 : 0);
    }

    const where = conditions.join(' AND ');
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            o.opportunity_id,
            o.title,
            o.slug,
            o.opportunity_type,
            o.summary,
            o.application_method,
            o.application_url,
            o.application_deadline,
            o.is_featured,
            o.country,
            o.published_at,
            o.created_at,
            c.category_name,
            s.sector_name,
            u.full_name AS publisher_name,
            org.organisation_name,
            (
                SELECT ol.county
                FROM opportunity_locations ol
                WHERE ol.opportunity_id = o.opportunity_id
                LIMIT 1
            ) AS county,
            (
                SELECT ol.town
                FROM opportunity_locations ol
                WHERE ol.opportunity_id = o.opportunity_id
                LIMIT 1
            ) AS town,
            (
                SELECT COUNT(*)
                FROM opportunity_views ov
                WHERE ov.opportunity_id = o.opportunity_id
            ) AS view_count
         FROM opportunities o
         LEFT JOIN opportunity_details d
            ON d.opportunity_id = o.opportunity_id
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN users u ON u.user_id = o.publisher_user_id
         LEFT JOIN organisations org
            ON org.organisation_id = o.organisation_id
         WHERE ${where}
         ORDER BY o.is_featured DESC, o.published_at DESC
         LIMIT ? OFFSET ?`,
        [...values, safeLimit, safeOffset]
    );

    const [countRows] = await db.query(
        `SELECT COUNT(*) AS total
         FROM opportunities o
         LEFT JOIN opportunity_details d
            ON d.opportunity_id = o.opportunity_id
         WHERE ${where}`,
        values
    );

    return {
        opportunities: rows,
        pagination: {
            total: Number(countRows[0].total),
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + rows.length < Number(countRows[0].total)
        }
    };
}

async function getFeaturedOpportunities(limit = 10) {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const [rows] = await db.query(
        `SELECT
            o.opportunity_id,
            o.title,
            o.slug,
            o.opportunity_type,
            o.summary,
            o.application_deadline,
            o.country,
            o.published_at,
            c.category_name,
            s.sector_name,
            org.organisation_name
         FROM opportunities o
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN organisations org
            ON org.organisation_id = o.organisation_id
         WHERE o.publication_status = 'published'
           AND o.is_featured = 1
           AND (o.application_deadline IS NULL OR o.application_deadline >= CURDATE())
         ORDER BY o.published_at DESC
         LIMIT ?`,
        [safeLimit]
    );

    return rows;
}

async function getLatestOpportunities(limit = 10) {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const [rows] = await db.query(
        `SELECT
            o.opportunity_id,
            o.title,
            o.slug,
            o.opportunity_type,
            o.summary,
            o.application_deadline,
            o.country,
            o.published_at,
            c.category_name,
            s.sector_name,
            org.organisation_name
         FROM opportunities o
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN organisations org
            ON org.organisation_id = o.organisation_id
         WHERE o.publication_status = 'published'
           AND (o.application_deadline IS NULL OR o.application_deadline >= CURDATE())
         ORDER BY o.published_at DESC
         LIMIT ?`,
        [safeLimit]
    );

    return rows;
}

async function getSimilarOpportunities(opportunityId, limit = 5) {
    const safeLimit = Math.min(Math.max(Number(limit) || 5, 1), 20);

    const [rows] = await db.query(
        `SELECT
            o.opportunity_id,
            o.title,
            o.slug,
            o.opportunity_type,
            o.summary,
            o.application_deadline,
            o.country,
            c.category_name,
            s.sector_name
         FROM opportunities current
         INNER JOIN opportunities o
            ON o.opportunity_id <> current.opportunity_id
            AND (
                o.category_id = current.category_id
                OR o.sector_id = current.sector_id
                OR o.opportunity_type = current.opportunity_type
            )
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         WHERE current.opportunity_id = ?
           AND o.publication_status = 'published'
           AND (o.application_deadline IS NULL OR o.application_deadline >= CURDATE())
         ORDER BY
            (o.category_id = current.category_id) DESC,
            (o.sector_id = current.sector_id) DESC,
            o.published_at DESC
         LIMIT ?`,
        [opportunityId, safeLimit]
    );

    return rows;
}

module.exports = {
    searchOpportunities,
    getFeaturedOpportunities,
    getLatestOpportunities,
    getSimilarOpportunities
};
