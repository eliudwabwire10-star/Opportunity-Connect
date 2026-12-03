
const db = require('../config/db');

const OPPORTUNITY_TYPES = [
    'job',
    'internship',
    'scholarship',
    'volunteering',
    'fellowship',
    'grant',
    'tender',
    'training',
    'competition',
    'event',
    'other'
];

const APPLICATION_METHODS = [
    'platform',
    'external_link',
    'email',
    'physical'
];

const WORK_ARRANGEMENTS = [
    'onsite',
    'remote',
    'hybrid',
    'not_applicable'
];

function validateApplicationUrl(value) {
    if (!value || !String(value).trim()) {
        throw new Error('A valid application URL is required.');
    }

    let parsed;

    try {
        parsed = new URL(String(value).trim());
    } catch {
        throw new Error('Enter a valid application URL beginning with https:// or http://.');
    }

    if (
        !['https:', 'http:'].includes(parsed.protocol) ||
        !parsed.hostname ||
        parsed.username ||
        parsed.password
    ) {
        throw new Error('Application URLs must use http:// or https:// and cannot contain embedded credentials.');
    }

    return parsed.href;
}

function createSlug(title) {
    const base = String(title)
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    return `${base}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function validateTextArray(items, fieldName) {
    if (items === undefined) return undefined;

    if (!Array.isArray(items)) {
        throw new Error(`${fieldName} must be an array.`);
    }

    return items
        .map(item => String(item).trim())
        .filter(Boolean);
}

function validateLocations(data, defaultCountry = 'Kenya') {
    if (data.locations !== undefined) {
        if (!Array.isArray(data.locations)) {
            throw new Error('Locations must be an array.');
        }

        return data.locations.map(location => {
            const arrangement = location.workArrangement || 'not_applicable';

            if (!WORK_ARRANGEMENTS.includes(arrangement)) {
                throw new Error('Invalid work arrangement.');
            }

            return {
                country: location.country || defaultCountry,
                county: location.county || null,
                town: location.town || null,
                address: location.address || null,
                workArrangement: arrangement
            };
        });
    }

    if (data.location !== undefined) {
        if (!data.location || typeof data.location !== 'object') {
            throw new Error('Location must be an object.');
        }

        const location = data.location;
        const arrangement = location.workArrangement || 'not_applicable';

        if (!WORK_ARRANGEMENTS.includes(arrangement)) {
            throw new Error('Invalid work arrangement.');
        }

        if (!Object.keys(location).length) return [];

        return [{
            country: location.country || defaultCountry,
            county: location.county || null,
            town: location.town || null,
            address: location.address || null,
            workArrangement: arrangement
        }];
    }

    return undefined;
}

async function insertLocations(connection, opportunityId, locations) {
    if (locations.some(location => !location.county)) {
        throw new Error('Select a county for every opportunity location, or choose All Counties (National).');
    }

    const selectedCounties = [...new Set(
        locations
            .map(location => location.county)
            .filter(county => county && !['All Counties', 'All Counties (National)'].includes(county))
    )];
    if (selectedCounties.length) {
        const [validCounties] = await connection.query(
            `SELECT county_name FROM counties WHERE is_active = 1 AND county_name IN (${selectedCounties.map(() => '?').join(',')})`, selectedCounties
        );
        if (validCounties.length !== selectedCounties.length) throw new Error('One or more selected counties are invalid.');
    }
    for (const location of locations) {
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
                location.country,
                ['All Counties', 'All Counties (National)'].includes(location.county)
                    ? 'All Counties'
                    : location.county,
                location.town,
                location.address,
                location.workArrangement
            ]
        );
    }
}

async function replaceTextItems(
    connection,
    opportunityId,
    tableName,
    columnName,
    items
) {
    const allowedTables = {
        opportunity_requirements: 'requirement_text',
        opportunity_benefits: 'benefit_text'
    };

    if (allowedTables[tableName] !== columnName) {
        throw new Error('Invalid opportunity item table.');
    }

    await connection.query(
        `DELETE FROM ${tableName}
         WHERE opportunity_id = ?`,
        [opportunityId]
    );

    for (const item of items) {
        await connection.query(
            `INSERT INTO ${tableName}
                (opportunity_id, ${columnName})
             VALUES (?, ?)`,
            [opportunityId, item]
        );
    }
}

async function replaceTags(connection, opportunityId, tags) {
    await connection.query(
        `DELETE FROM opportunity_tags
         WHERE opportunity_id = ?`,
        [opportunityId]
    );

    const uniqueTags = [
        ...new Set(
            tags
                .map(tag => String(tag).trim().toLowerCase())
                .filter(Boolean)
        )
    ];

    for (const tagName of uniqueTags) {
        await connection.query(
            `INSERT IGNORE INTO tags (tag_name)
             VALUES (?)`,
            [tagName]
        );

        const [tagRows] = await connection.query(
            `SELECT tag_id
             FROM tags
             WHERE tag_name = ?
             LIMIT 1`,
            [tagName]
        );

        if (!tagRows.length) {
            throw new Error(`Unable to create or find tag: ${tagName}`);
        }

        await connection.query(
            `INSERT INTO opportunity_tags
                (opportunity_id, tag_id)
             VALUES (?, ?)`,
            [opportunityId, tagRows[0].tag_id]
        );
    }
}

async function createOpportunity(userId, data) {
    const {
        organisationId = null,
        sectorId = null,
        title,
        opportunityType,
        summary = null,
        applicationMethod = 'platform',
        applicationUrl = null,
        applicationEmail = null,
        applicationDeadline = null,
        publicationStatus: requestedPublicationStatus = 'draft',
        country = 'Kenya',
        details = {},
        requirements = [],
        benefits = [],
        tags = []
    } = data;

    let publicationStatus = requestedPublicationStatus;
    const configuredOwnerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();
    const [ownerRows] = await db.query(
        'SELECT email FROM users WHERE user_id = ? LIMIT 1',
        [userId]
    );
    const isPlatformOwner = Boolean(configuredOwnerEmail) &&
        ownerRows.length > 0 &&
        String(ownerRows[0].email || '').trim().toLowerCase() === configuredOwnerEmail;

    // The configured platform owner may publish personal opportunities directly.
    if (isPlatformOwner) {
        publicationStatus = 'published';
    }

    if (!userId || !sectorId || !title || !String(title).trim() || !opportunityType) {
        throw new Error('Publisher, sector, opportunity title and opportunity type are required.');
    }

    if (!OPPORTUNITY_TYPES.includes(opportunityType)) {
        throw new Error('Invalid opportunity type.');
    }

    if (!APPLICATION_METHODS.includes(applicationMethod)) {
        throw new Error('Invalid application method.');
    }

    if (!['draft', 'pending_review', 'published'].includes(publicationStatus) ||
        (publicationStatus === 'published' && !isPlatformOwner)) {
        throw new Error('A new opportunity must be saved as a draft or submitted for review.');
    }

    const validatedApplicationUrl = applicationMethod === 'external_link'
        ? validateApplicationUrl(applicationUrl)
        : applicationUrl;


    if (applicationMethod === 'email' && !applicationEmail) {
        throw new Error('An application email address is required for email applications.');
    }

    if (organisationId) {
        const [membership] = await db.query(
            `SELECT organisation_member_id
             FROM organisation_members
             WHERE organisation_id = ?
               AND user_id = ?
               AND member_role IN ('owner', 'admin', 'editor')
               AND membership_status = 'active'
             LIMIT 1`,
            [organisationId, userId]
        );

        if (!membership.length) {
            throw new Error('You are not authorised to publish opportunities for this organisation.');
        }
    }

    const cleanRequirements = validateTextArray(requirements, 'Requirements');
    const cleanBenefits = validateTextArray(benefits, 'Benefits');
    const cleanTags = validateTextArray(tags, 'Tags');
    const locations = validateLocations(data, country);
    if (!locations || locations.length === 0) throw new Error('Select at least one county, or choose All Counties (National).');

    if (!details || typeof details !== 'object' || Array.isArray(details)) {
        throw new Error('Opportunity details must be an object.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [activeSector] = await connection.query(
            'SELECT sector_id FROM sectors WHERE sector_id = ? AND is_active = 1 LIMIT 1',
            [sectorId]
        );
        if (!activeSector.length) {
            throw new Error('Select a valid active sector for this opportunity.');
        }

        const slug = createSlug(title);

        const [result] = await connection.query(
            `INSERT INTO opportunities
                (
                    publisher_user_id,
                    organisation_id,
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
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?,
                     IF(? = 'published', NOW(), NULL), NOW(), NOW())`,
            [
                userId,
                organisationId,
                sectorId,
                String(title).trim(),
                slug,
                opportunityType,
                summary,
                applicationMethod,
                validatedApplicationUrl,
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
                details.fullDescription || '',
                details.responsibilities || null,
                details.qualifications || null,
                details.howToApply || null,
                details.additionalInformation || null
            ]
        );

        if (locations && locations.length) {
            await insertLocations(connection, opportunityId, locations);
        }

        if (cleanRequirements.length) {
            for (const item of cleanRequirements) {
                await connection.query(
                    `INSERT INTO opportunity_requirements
                        (opportunity_id, requirement_text)
                     VALUES (?, ?)`,
                    [opportunityId, item]
                );
            }
        }

        if (cleanBenefits.length) {
            for (const item of cleanBenefits) {
                await connection.query(
                    `INSERT INTO opportunity_benefits
                        (opportunity_id, benefit_text)
                     VALUES (?, ?)`,
                    [opportunityId, item]
                );
            }
        }

        if (cleanTags.length) {
            await replaceTags(connection, opportunityId, cleanTags);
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
            s.sector_name,
            d.full_description,
            d.responsibilities,
            d.qualifications,
            d.how_to_apply,
            d.additional_information
         FROM opportunities o
         LEFT JOIN users u ON u.user_id = o.publisher_user_id
         LEFT JOIN organisations org ON org.organisation_id = o.organisation_id
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN opportunity_details d ON d.opportunity_id = o.opportunity_id
         WHERE o.opportunity_id = ?
         LIMIT 1`,
        [opportunityId]
    );

    if (!rows.length) return null;

    const opportunity = rows[0];

    const [locations] = await db.query(
        `SELECT *
         FROM opportunity_locations
         WHERE opportunity_id = ?
         ORDER BY location_id ASC`,
        [opportunityId]
    );

    const [requirements] = await db.query(
        `SELECT requirement_id, requirement_text
         FROM opportunity_requirements
         WHERE opportunity_id = ?
         ORDER BY requirement_id ASC`,
        [opportunityId]
    );

    const [benefits] = await db.query(
        `SELECT benefit_id, benefit_text
         FROM opportunity_benefits
         WHERE opportunity_id = ?
         ORDER BY benefit_id ASC`,
        [opportunityId]
    );

    const [media] = await db.query(
        `SELECT media_id, media_type, media_url, display_order
         FROM opportunity_media
         WHERE opportunity_id = ?
         ORDER BY display_order ASC, media_id ASC`,
        [opportunityId]
    );

    const [tags] = await db.query(
        `SELECT t.tag_id, t.tag_name
         FROM opportunity_tags ot
         INNER JOIN tags t ON t.tag_id = ot.tag_id
         WHERE ot.opportunity_id = ?
         ORDER BY t.tag_name ASC`,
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

        const resultingSectorId = data.sectorId !== undefined
            ? data.sectorId
            : existing.sector_id;

        if (!resultingSectorId) {
            throw new Error('Select a sector for this opportunity.');
        }

        const [activeSector] = await connection.query(
            'SELECT sector_id FROM sectors WHERE sector_id = ? AND is_active = 1 LIMIT 1',
            [resultingSectorId]
        );
        if (!activeSector.length) {
            throw new Error('Select a valid active sector for this opportunity.');
        }

        if (data.sectorId !== undefined && !data.sectorId) {
            throw new Error('Select a sector for this opportunity.');
        }

        if (existing.publication_status === 'archived') {
            throw new Error('Archived opportunities cannot be edited.');
        }

        const allowedFields = {
            title: 'title',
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
        const previousData = { ...existing };
        const updatedData = { ...existing };

        for (const [key, column] of Object.entries(allowedFields)) {
            if (data[key] !== undefined) {
                if (
                    key === 'opportunityType' &&
                    !OPPORTUNITY_TYPES.includes(data[key])
                ) {
                    throw new Error('Invalid opportunity type.');
                }

                if (
                    key === 'applicationMethod' &&
                    !APPLICATION_METHODS.includes(data[key])
                ) {
                    throw new Error('Invalid application method.');
                }

                if (key === 'title' && !String(data[key]).trim()) {
                    throw new Error('Opportunity title cannot be empty.');
                }

                updates.push(`${column} = ?`);
                values.push(
                    key === 'title'
                        ? String(data[key]).trim()
                        : key === 'applicationUrl' && data[key]
                            ? validateApplicationUrl(data[key])
                            : data[key]
                );
                updatedData[column] = data[key];
            }
        }

        if (data.title !== undefined) {
            updates.push('slug = ?');
            values.push(createSlug(data.title));
        }

        const resultingApplicationMethod =
            data.applicationMethod || existing.application_method;
        const resultingApplicationUrl =
            data.applicationUrl !== undefined
                ? data.applicationUrl
                : existing.application_url;

        if (resultingApplicationMethod === 'external_link') {
            validateApplicationUrl(resultingApplicationUrl);
        }

        if (
            data.applicationMethod === 'email' &&
            !(data.applicationEmail || existing.application_email)
        ) {
            throw new Error('An application email address is required for email applications.');
        }

        if (updates.length) {
            await connection.query(
                `UPDATE opportunities
                 SET ${updates.join(', ')},
                     updated_at = NOW()
                 WHERE opportunity_id = ?`,
                [...values, opportunityId]
            );
        }

        if (data.details !== undefined) {
            if (!data.details || typeof data.details !== 'object' || Array.isArray(data.details)) {
                throw new Error('Opportunity details must be an object.');
            }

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
                    const columns = [];
                    const insertValues = [];

                    for (const [key, column] of Object.entries(detailFields)) {
                        if (data.details[key] !== undefined) {
                            columns.push(column);
                            insertValues.push(data.details[key]);
                        }
                    }

                    if (!columns.includes('full_description')) {
                        columns.push('full_description');
                        insertValues.push('');
                    }

                    await connection.query(
                        `INSERT INTO opportunity_details
                            (opportunity_id, ${columns.join(', ')})
                         VALUES (?, ${columns.map(() => '?').join(', ')})`,
                        [opportunityId, ...insertValues]
                    );
                }
            }
        }

        if (data.locations !== undefined || data.location !== undefined) {
            const locations = validateLocations(
                data,
                data.country || existing.country
            );
            if (!locations || locations.length === 0) throw new Error('Select at least one county, or choose All Counties (National).');

            await connection.query(
                `DELETE FROM opportunity_locations
                 WHERE opportunity_id = ?`,
                [opportunityId]
            );

            if (locations.length) {
                await insertLocations(connection, opportunityId, locations);
            }
        }

        if (data.requirements !== undefined) {
            const items = validateTextArray(data.requirements, 'Requirements');
            await replaceTextItems(
                connection,
                opportunityId,
                'opportunity_requirements',
                'requirement_text',
                items
            );
        }

        if (data.benefits !== undefined) {
            const items = validateTextArray(data.benefits, 'Benefits');
            await replaceTextItems(
                connection,
                opportunityId,
                'opportunity_benefits',
                'benefit_text',
                items
            );
        }

        if (data.tags !== undefined) {
            const items = validateTextArray(data.tags, 'Tags');
            await replaceTags(connection, opportunityId, items);
        }

        const [currentRows] = await connection.query(
            `SELECT *
             FROM opportunities
             WHERE opportunity_id = ?
             LIMIT 1`,
            [opportunityId]
        );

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
                JSON.stringify(currentRows[0])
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
    // Publishers can submit for review, close, archive or return an
    // opportunity to draft. Publishing is reserved for moderation.
    const allowedStatuses = [
        'draft',
        'pending_review',
        'closed',
        'archived'
    ];

    if (!allowedStatuses.includes(newStatus)) {
        throw new Error('Invalid publisher publication status. Publishing or rejecting an opportunity requires moderation.');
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

        if (previousStatus === newStatus) {
            throw new Error('The opportunity already has this publication status.');
        }

        await connection.query(
            `UPDATE opportunities
             SET publication_status = ?,
                 updated_at = NOW()
             WHERE opportunity_id = ?`,
            [newStatus, opportunityId]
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

async function listPublisherOpportunities(
    userId,
    { limit = 20, offset = 0 } = {}
) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            o.*,
            s.sector_name,
            org.organisation_name
         FROM opportunities o
         LEFT JOIN sectors s ON s.sector_id = o.sector_id
         LEFT JOIN organisations org ON org.organisation_id = o.organisation_id
         WHERE o.publisher_user_id = ?
         ORDER BY o.created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function deleteOpportunity(opportunityId, userId) {
    // Do not physically delete opportunities. Applications and history
    // records may refer to them. Archive the opportunity instead.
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

        if (previousStatus === 'archived') {
            await connection.commit();

            return {
                success: true,
                message: 'Opportunity is already archived.'
            };
        }

        await connection.query(
            `UPDATE opportunities
             SET publication_status = 'archived',
                 updated_at = NOW()
             WHERE opportunity_id = ?`,
            [opportunityId]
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
             VALUES (?, ?, 'archived', ?, 'Opportunity archived by publisher', NOW())`,
            [opportunityId, previousStatus, userId]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Opportunity archived successfully.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    createOpportunity,
    getOpportunityById,
    updateOpportunity,
    changePublicationStatus,
    listPublisherOpportunities,
    deleteOpportunity
};
