
const db = require('../config/db');

function createSlug(title) {
    const base = String(title)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    return `${base}-${Date.now().toString(36)}`;
}

async function createOpportunity(userId, data) {
    const {
        organisationId = null,
        categoryId = null,
        sectorId = null,
        title,
        opportunityType,
        summary = null,
        applicationMethod = null,
        applicationUrl = null,
        applicationEmail = null,
        applicationDeadline = null,
        publicationStatus = 'draft',
        country = 'Kenya',
        details = {},
        location = {},
        requirements = [],
        benefits = [],
        tags = []
    } = data;

    if (!userId || !title || !opportunityType) {
        throw new Error('Publisher, opportunity title and opportunity type are required.');
    }

    if (!['draft', 'published'].includes(publicationStatus)) {
        throw new Error('Invalid initial publication status.');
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
            throw new Error('You are not an active member of this organisation.');
        }
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const slug = createSlug(title);

        const [result] = await connection.query(
            `INSERT INTO opportunities
                (
                    publisher_user_id,
                    organisation_id,
                    category_id,
                    sector_id,
                    title,
                    slug,
                    opportunity_type,
                    summary,
                    application_method,
                    application_url,
                    application_email,
                    application_deadline,
                    publication_status,
                    is_featured,
                    country,
                    published_at,
                    created_at,
                    updated_at
                )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 
                     IF(? = 'published', NOW(), NULL), NOW(), NOW())`,
            [
                userId,
                organisationId,
                categoryId,
                sectorId,
                title.trim(),
                slug,
                opportunityType,
                summary,
                applicationMethod,
                applicationUrl,
                applicationEmail,
                applicationDeadline,
                publicationStatus,
                country,
                publicationStatus
            ]
        );

        const opportunityId = result.insertId;

        await connection.query(
            `INSERT INTO opportunity_details
                (
                    opportunity_id,
                    full_description,
                    responsibilities,
                    qualifications,
                    how_to_apply,
                    additional_information
                )
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                opportunityId,
                details.fullDescription || null,
                details.responsibilities || null,
                details.qualifications || null,
                details.howToApply || null,
                details.additionalInformation || null
            ]
        );

        if (Object.keys(location).length > 0) {
            await connection.query(
                `INSERT INTO opportunity_locations
                    (
                        opportunity_id,
                        country,
                        county,
                        town,
                        address,
                        work_arrangement
                    )
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    opportunityId,
                    location.country || country,
                    location.county || null,
                    location.town || null,
                    location.address || null,
                    location.workArrangement || null
                ]
            );
        }

        for (const requirement of requirements) {
            if (String(requirement).trim()) {
                await connection.query(
                    `INSERT INTO opportunity_requirements
                        (opportunity_id, requirement_text)
                     VALUES (?, ?)`,
                    [opportunityId, String(requirement).trim()]
                );
            }
        }

        for (const benefit of benefits) {
            if (String(benefit).trim()) {
                await connection.query(
                    `INSERT INTO opportunity_benefits
                        (opportunity_id, benefit_text)
                     VALUES (?, ?)`,
                    [opportunityId, String(benefit).trim()]
                );
            }
        }

        for (const tag of tags) {
            const tagName = String(tag).trim().toLowerCase();

            if (!tagName) continue;

            const [tagRows] = await connection.query(
                `SELECT tag_id FROM tags WHERE tag_name = ? LIMIT 1`,
                [tagName]
            );

            let tagId;

            if (tagRows.length) {
                tagId = tagRows[0].tag_id;
            } else {
                const [tagResult] = await connection.query(
                    `INSERT INTO tags (tag_name) VALUES (?)`,
                    [tagName]
                );
                tagId = tagResult.insertId;
            }

            await connection.query(
                `INSERT IGNORE INTO opportunity_tags
                    (opportunity_id, tag_id)
                 VALUES (?, ?)`,
                [opportunityId, tagId]
            );
        }

        await connection.query(
            `INSERT INTO opportunity_status_history
                (
                    opportunity_id,
                    previous_status,
                    new_status,
                    changed_by,
                    change_reason,
                    changed_at
                )
             VALUES (?, NULL, ?, ?, 'Opportunity created', NOW())`,
            [opportunityId, publicationStatus, userId]
        );

        await connection.commit();

        return getOpportunityById(opportunityId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getOpportunityById(opportunityId) {
    const [rows] = await db.query(
        `SELECT
            o.*,
            u.full_name AS publisher_name,
            org.organisation_name,
            c.category_name,
            s.sector_name,
            d.full_description,
            d.responsibilities,
            d.qualifications,
            d.how_to_apply,
            d.additional_information
         FROM opportunities o
         LEFT JOIN users u ON u.user_id = o.publisher_user_id
         LEFT JOIN organisations org ON org.organisation_id = o.organisation_id
         LEFT JOIN categories c ON c.category_id = o.category_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN opportunity_details d ON d.opportunity_id = o.opportunity_id
         WHERE o.opportunity_id = ?
         LIMIT 1`,
        [opportunityId]
    );

    if (!rows.length) return null;

    const opportunity = rows[0];

    const [locations] = await db.query(
        `SELECT * FROM opportunity_locations WHERE opportunity_id = ?`,
        [opportunityId]
    );

    const [requirements] = await db.query(
        `SELECT requirement_id, requirement_text
         FROM opportunity_requirements
         WHERE opportunity_id = ?`,
        [opportunityId]
    );

    const [benefits] = await db.query(
        `SELECT benefit_id, benefit_text
         FROM opportunity_benefits
         WHERE opportunity_id = ?`,
        [opportunityId]
    );

    const [media] = await db.query(
        `SELECT media_id, media_type, media_url, display_order
         FROM opportunity_media
         WHERE opportunity_id = ?
         ORDER BY display_order ASC`,
        [opportunityId]
    );

    const [tags] = await db.query(
        `SELECT t.tag_id, t.tag_name
         FROM opportunity_tags ot
         INNER JOIN tags t ON t.tag_id = ot.tag_id
         WHERE ot.opportunity_id = ?`,
        [opportunityId]
    );

    return {
        ...opportunity,
        locations,
        requirements,
        benefits,
        media,
        tags
    };
}

async function updateOpportunity(opportunityId, userId, data) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.query(
            `SELECT *
             FROM opportunities
             WHERE opportunity_id = ?
               AND publisher_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [opportunityId, userId]
        );

        if (!existingRows.length) {
            throw new Error('Opportunity not found or you do not have permission to edit it.');
        }

        const existing = existingRows[0];

        const allowedFields = {
            title: 'title',
            categoryId: 'category_id',
            sectorId: 'sector_id',
            opportunityType: 'opportunity_type',
            summary: 'summary',
            applicationMethod: 'application_method',
            applicationUrl: 'application_url',
            applicationEmail: 'application_email',
            applicationDeadline: 'application_deadline',
            country: 'country'
        };

        const updates = [];
        const values = [];

        for (const [key, column] of Object.entries(allowedFields)) {
            if (data[key] !== undefined) {
                updates.push(`${column} = ?`);
                values.push(data[key]);
            }
        }

        if (data.title !== undefined) {
            updates.push('slug = ?');
            values.push(createSlug(data.title));
        }

        updates.push('updated_at = NOW()');

        const previousData = { ...existing };
        const updatedData = { ...existing };

        for (const [key, column] of Object.entries(allowedFields)) {
            if (data[key] !== undefined) {
                updatedData[column] = data[key];
            }
        }

        if (updates.length > 0) {
            await connection.query(
                `UPDATE opportunities
                 SET ${updates.join(', ')}
                 WHERE opportunity_id = ?`,
                [...values, opportunityId]
            );
        }

        if (data.details) {
            const detailFields = {
                fullDescription: 'full_description',
                responsibilities: 'responsibilities',
                qualifications: 'qualifications',
                howToApply: 'how_to_apply',
                additionalInformation: 'additional_information'
            };

            const detailUpdates = [];
            const detailValues = [];

            for (const [key, column] of Object.entries(detailFields)) {
                if (data.details[key] !== undefined) {
                    detailUpdates.push(`${column} = ?`);
                    detailValues.push(data.details[key]);
                }
            }

            if (detailUpdates.length) {
                const [detailRows] = await connection.query(
                    `SELECT detail_id
                     FROM opportunity_details
                     WHERE opportunity_id = ?
                     LIMIT 1`,
                    [opportunityId]
                );

                if (detailRows.length) {
                    await connection.query(
                        `UPDATE opportunity_details
                         SET ${detailUpdates.join(', ')}
                         WHERE opportunity_id = ?`,
                        [...detailValues, opportunityId]
                    );
                } else {
                    const columns = Object.keys(data.details)
                        .filter(key => detailFields[key] && data.details[key] !== undefined)
                        .map(key => detailFields[key]);

                    const insertValues = Object.keys(data.details)
                        .filter(key => detailFields[key] && data.details[key] !== undefined)
                        .map(key => data.details[key]);

                    await connection.query(
                        `INSERT INTO opportunity_details
                            (opportunity_id, ${columns.join(', ')})
                         VALUES (?, ${columns.map(() => '?').join(', ')})`,
                        [opportunityId, ...insertValues]
                    );
                }
            }
        }

        await connection.query(
            `INSERT INTO opportunity_edit_history
                (
                    opportunity_id,
                    edited_by,
                    previous_data,
                    updated_data,
                    edited_at
                )
             VALUES (?, ?, ?, ?, NOW())`,
            [
                opportunityId,
                userId,
                JSON.stringify(previousData),
                JSON.stringify(updatedData)
            ]
        );

        await connection.commit();

        return getOpportunityById(opportunityId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function changePublicationStatus({
    opportunityId,
    userId,
    newStatus,
    reason = null
}) {
    const allowedStatuses = ['draft', 'published', 'closed', 'archived'];

    if (!allowedStatuses.includes(newStatus)) {
        throw new Error('Invalid publication status.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT publication_status
             FROM opportunities
             WHERE opportunity_id = ?
               AND publisher_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [opportunityId, userId]
        );

        if (!rows.length) {
            throw new Error('Opportunity not found or access denied.');
        }

        const previousStatus = rows[0].publication_status;

        await connection.query(
            `UPDATE opportunities
             SET publication_status = ?,
                 published_at = IF(? = 'published', COALESCE(published_at, NOW()), published_at),
                 updated_at = NOW()
             WHERE opportunity_id = ?`,
            [newStatus, newStatus, opportunityId]
        );

        await connection.query(
            `INSERT INTO opportunity_status_history
                (
                    opportunity_id,
                    previous_status,
                    new_status,
                    changed_by,
                    change_reason,
                    changed_at
                )
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [opportunityId, previousStatus, newStatus, userId, reason]
        );

        await connection.commit();

        return getOpportunityById(opportunityId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function listPublisherOpportunities(userId, { limit = 20, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT *
         FROM opportunities
         WHERE publisher_user_id = ?
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function deleteOpportunity(opportunityId, userId) {
    const [result] = await db.query(
        `DELETE FROM opportunities
         WHERE opportunity_id = ?
           AND publisher_user_id = ?`,
        [opportunityId, userId]
    );

    if (!result.affectedRows) {
        throw new Error('Opportunity not found or access denied.');
    }

    return { success: true };
}

module.exports = {
    createOpportunity,
    getOpportunityById,
    updateOpportunity,
    changePublicationStatus,
    listPublisherOpportunities,
    deleteOpportunity
};
