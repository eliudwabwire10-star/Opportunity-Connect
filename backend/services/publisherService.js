const db = require('../config/db');

const PUBLISHER_TYPES = ['individual', 'organisation'];

function normaliseIds(values, fieldName) {
    if (!Array.isArray(values)) {
        throw new Error(`${fieldName} must be an array.`);
    }

    const ids = values.map(Number);

    if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) {
        throw new Error(`${fieldName} contains an invalid ID.`);
    }

    return [...new Set(ids)];
}

async function validateClassifications(connection, sectorIds, countyIds) {
    if (!sectorIds.length) throw new Error('Select at least one publisher sector.');
    if (!countyIds.length) throw new Error('Select at least one operating county.');

    const [sectors] = await connection.query(
        `SELECT sector_id FROM sectors
         WHERE is_active = 1
           AND sector_id IN (${sectorIds.map(() => '?').join(',')})`,
        sectorIds
    );

    const [counties] = await connection.query(
        `SELECT county_id FROM counties
         WHERE is_active = 1
           AND county_id IN (${countyIds.map(() => '?').join(',')})`,
        countyIds
    );

    if (sectors.length !== sectorIds.length) {
        throw new Error('One or more selected sectors are invalid or inactive.');
    }

    if (counties.length !== countyIds.length) {
        throw new Error('One or more selected counties are invalid or inactive.');
    }
}

async function replacePublisherClassifications(
    connection,
    profileId,
    sectorIds,
    countyIds
) {
    const cleanSectorIds = normaliseIds(sectorIds, 'Sector selections');
    const cleanCountyIds = normaliseIds(countyIds, 'County selections');

    await validateClassifications(connection, cleanSectorIds, cleanCountyIds);

    await connection.query(
        'DELETE FROM publisher_sectors WHERE publisher_profile_id = ?',
        [profileId]
    );
    await connection.query(
        'DELETE FROM publisher_counties WHERE publisher_profile_id = ?',
        [profileId]
    );

    for (let index = 0; index < cleanSectorIds.length; index++) {
        await connection.query(
            `INSERT INTO publisher_sectors
                (publisher_profile_id, sector_id, is_primary)
             VALUES (?, ?, ?)`,
            [profileId, cleanSectorIds[index], index === 0 ? 1 : 0]
        );
    }

    for (let index = 0; index < cleanCountyIds.length; index++) {
        await connection.query(
            `INSERT INTO publisher_counties
                (publisher_profile_id, county_id, is_headquarters)
             VALUES (?, ?, ?)`,
            [profileId, cleanCountyIds[index], index === 0 ? 1 : 0]
        );
    }
}

async function getPublisherProfile(publisherProfileId, connection = db) {
    const [rows] = await connection.query(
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

    if (!rows.length) return null;

    const profile = rows[0];

    const [sectors] = await connection.query(
        `SELECT s.sector_id, s.sector_name, ps.is_primary
         FROM publisher_sectors ps
         INNER JOIN sectors s ON s.sector_id = ps.sector_id
         WHERE ps.publisher_profile_id = ?
         ORDER BY ps.is_primary DESC, s.sector_name ASC`,
        [publisherProfileId]
    );

    const [counties] = await connection.query(
        `SELECT c.county_id, c.county_name, pc.is_headquarters
         FROM publisher_counties pc
         INNER JOIN counties c ON c.county_id = pc.county_id
         WHERE pc.publisher_profile_id = ?
         ORDER BY pc.is_headquarters DESC, c.county_name ASC`,
        [publisherProfileId]
    );

    return {
        ...profile,
        sectors,
        counties,
        sector_ids: sectors.map(item => item.sector_id),
        county_ids: counties.map(item => item.county_id)
    };
}

async function createPublisherProfile({
    userId,
    publisherType,
    organisationId = null,
    displayName,
    description = null,
    sectorIds = [],
    countyIds = []
}) {
    if (!userId || !publisherType || !displayName || !String(displayName).trim()) {
        throw new Error('User, publisher type and display name are required.');
    }

    if (!PUBLISHER_TYPES.includes(publisherType)) {
        throw new Error('Invalid publisher type.');
    }

    const cleanSectorIds = normaliseIds(sectorIds, 'Sector selections');
    const cleanCountyIds = normaliseIds(countyIds, 'County selections');

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        if (organisationId) {
            const [membership] = await connection.query(
                `SELECT organisation_member_id
                 FROM organisation_members
                 WHERE organisation_id = ?
                   AND user_id = ?
                   AND membership_status = 'active'
                 LIMIT 1
                 FOR UPDATE`,
                [organisationId, userId]
            );

            if (!membership.length) {
                throw new Error('You must belong to the organisation to create its publisher profile.');
            }
        }

        const [existing] = await connection.query(
            `SELECT publisher_profile_id
             FROM publisher_profiles
             WHERE user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [userId]
        );

        if (existing.length) {
            throw new Error('This user already has a publisher profile.');
        }

        await validateClassifications(connection, cleanSectorIds, cleanCountyIds);

        const [result] = await connection.query(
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
                String(displayName).trim(),
                description
            ]
        );

        await replacePublisherClassifications(
            connection,
            result.insertId,
            cleanSectorIds,
            cleanCountyIds
        );

        await connection.commit();
        return getPublisherProfile(result.insertId);

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function getPublisherByUserId(userId) {
    const [rows] = await db.query(
        `SELECT publisher_profile_id
         FROM publisher_profiles
         WHERE user_id = ?
         LIMIT 1`,
        [userId]
    );

    if (!rows.length) return null;
    return getPublisherProfile(rows[0].publisher_profile_id);
}

async function updatePublisherProfile(userId, data) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [profileRows] = await connection.query(
            `SELECT publisher_profile_id
             FROM publisher_profiles
             WHERE user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [userId]
        );

        if (!profileRows.length) {
            throw new Error('Publisher profile not found.');
        }

        const profileId = profileRows[0].publisher_profile_id;
        const allowedFields = {
            displayName: 'display_name',
            description: 'description',
            publisherType: 'publisher_type'
        };

        const updates = [];
        const values = [];

        for (const [key, column] of Object.entries(allowedFields)) {
            if (data[key] !== undefined) {
                if (key === 'displayName' && !String(data[key]).trim()) {
                    throw new Error('Publisher display name cannot be empty.');
                }

                if (key === 'publisherType' && !PUBLISHER_TYPES.includes(data[key])) {
                    throw new Error('Invalid publisher type.');
                }

                updates.push(`${column} = ?`);
                values.push(
                    key === 'displayName' ? String(data[key]).trim() : data[key]
                );
            }
        }

        if (updates.length) {
            await connection.query(
                `UPDATE publisher_profiles
                 SET ${updates.join(', ')}
                 WHERE publisher_profile_id = ?`,
                [...values, profileId]
            );
        }

        if (data.sectorIds !== undefined || data.countyIds !== undefined) {
            const current = await getPublisherProfile(profileId, connection);
            await replacePublisherClassifications(
                connection,
                profileId,
                data.sectorIds !== undefined ? data.sectorIds : current.sector_ids,
                data.countyIds !== undefined ? data.countyIds : current.county_ids
            );
        }

        if (!updates.length &&
            data.sectorIds === undefined &&
            data.countyIds === undefined) {
            throw new Error('No publisher profile changes were provided.');
        }

        await connection.commit();
        return getPublisherByUserId(userId);

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function listPublishers({
    search = '',
    verificationStatus = null,
    sectorId = null,
    countyId = null,
    limit = 20,
    offset = 0
} = {}) {
    const conditions = [];
    const values = [];

    if (search) {
        conditions.push('(pp.display_name LIKE ? OR u.full_name LIKE ?)');
        const term = `%${String(search).trim()}%`;
        values.push(term, term);
    }

    if (verificationStatus) {
        conditions.push('pp.verification_status = ?');
        values.push(verificationStatus);
    }

    if (sectorId) {
        conditions.push(`EXISTS (
            SELECT 1 FROM publisher_sectors psf
            WHERE psf.publisher_profile_id = pp.publisher_profile_id
              AND psf.sector_id = ?
        )`);
        values.push(Number(sectorId));
    }

    if (countyId) {
        conditions.push(`EXISTS (
            SELECT 1 FROM publisher_counties pcf
            WHERE pcf.publisher_profile_id = pp.publisher_profile_id
              AND pcf.county_id = ?
        )`);
        values.push(Number(countyId));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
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

    if (!rows.length) return [];

    const profileIds = rows.map(row => row.publisher_profile_id);
    const placeholders = profileIds.map(() => '?').join(',');

    const [sectorRows] = await db.query(
        `SELECT ps.publisher_profile_id, s.sector_id, s.sector_name, ps.is_primary
         FROM publisher_sectors ps
         INNER JOIN sectors s ON s.sector_id = ps.sector_id
         WHERE ps.publisher_profile_id IN (${placeholders})
         ORDER BY ps.is_primary DESC, s.sector_name ASC`,
        profileIds
    );

    const [countyRows] = await db.query(
        `SELECT pc.publisher_profile_id, c.county_id, c.county_name, pc.is_headquarters
         FROM publisher_counties pc
         INNER JOIN counties c ON c.county_id = pc.county_id
         WHERE pc.publisher_profile_id IN (${placeholders})
         ORDER BY pc.is_headquarters DESC, c.county_name ASC`,
        profileIds
    );

    return rows.map(profile => {
        const sectors = sectorRows.filter(
            item => item.publisher_profile_id === profile.publisher_profile_id
        );
        const counties = countyRows.filter(
            item => item.publisher_profile_id === profile.publisher_profile_id
        );

        return {
            ...profile,
            sectors,
            counties,
            sector_ids: sectors.map(item => item.sector_id),
            county_ids: counties.map(item => item.county_id)
        };
    });
}

module.exports = {
    createPublisherProfile,
    getPublisherProfile,
    getPublisherByUserId,
    updatePublisherProfile,
    listPublishers
};
