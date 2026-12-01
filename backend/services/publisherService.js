
const db = require('../config/db');

async function createPublisherProfile({
    userId,
    publisherType,
    organisationId = null,
    displayName,
    description = null,
    sectorIds = [],
    countyIds = []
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

    const cleanSectorIds = [...new Set((Array.isArray(sectorIds) ? sectorIds : []).map(Number).filter(Number.isInteger))];
    const cleanCountyIds = [...new Set((Array.isArray(countyIds) ? countyIds : []).map(Number).filter(Number.isInteger))];
    if (!cleanSectorIds.length) throw new Error('Select at least one publisher sector.');
    if (!cleanCountyIds.length) throw new Error('Select at least one operating county.');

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

    await replacePublisherClassifications(result.insertId, cleanSectorIds, cleanCountyIds);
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

    if (!rows.length) return null;
    const profile = rows[0];
    const [sectorRows] = await db.query(
        `SELECT s.sector_id, s.sector_name, ps.is_primary FROM publisher_sectors ps
         INNER JOIN sectors s ON s.sector_id = ps.sector_id
         WHERE ps.publisher_profile_id = ? ORDER BY ps.is_primary DESC, s.sector_name ASC`,
        [publisherProfileId]
    );
    const [countyRows] = await db.query(
        `SELECT c.county_id, c.county_name, pc.is_headquarters FROM publisher_counties pc
         INNER JOIN counties c ON c.county_id = pc.county_id
         WHERE pc.publisher_profile_id = ? ORDER BY pc.is_headquarters DESC, c.county_name ASC`,
        [publisherProfileId]
    );
    return { ...profile, sectors: sectorRows, counties: countyRows, sector_ids: sectorRows.map(x => x.sector_id), county_ids: countyRows.map(x => x.county_id) };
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

async function replacePublisherClassifications(profileId, sectorIds, countyIds) {
    const cleanSectors = [...new Set((Array.isArray(sectorIds) ? sectorIds : []).map(Number).filter(Number.isInteger))];
    const cleanCounties = [...new Set((Array.isArray(countyIds) ? countyIds : []).map(Number).filter(Number.isInteger))];
    if (!cleanSectors.length) throw new Error('Select at least one publisher sector.');
    if (!cleanCounties.length) throw new Error('Select at least one operating county.');
    const [validSectors] = await db.query(
        `SELECT sector_id FROM sectors WHERE is_active = 1 AND sector_id IN (${cleanSectors.map(() => '?').join(',')})`, cleanSectors
    );
    const [validCounties] = await db.query(
        `SELECT county_id FROM counties WHERE is_active = 1 AND county_id IN (${cleanCounties.map(() => '?').join(',')})`, cleanCounties
    );
    if (validSectors.length !== cleanSectors.length) throw new Error('One or more selected sectors are invalid.');
    if (validCounties.length !== cleanCounties.length) throw new Error('One or more selected counties are invalid.');
    await db.query('DELETE FROM publisher_sectors WHERE publisher_profile_id = ?', [profileId]);
    await db.query('DELETE FROM publisher_counties WHERE publisher_profile_id = ?', [profileId]);
    for (let i = 0; i < cleanSectors.length; i++) await db.query(
        'INSERT INTO publisher_sectors (publisher_profile_id, sector_id, is_primary) VALUES (?, ?, ?)', [profileId, cleanSectors[i], i === 0 ? 1 : 0]
    );
    for (let i = 0; i < cleanCounties.length; i++) await db.query(
        'INSERT INTO publisher_counties (publisher_profile_id, county_id, is_headquarters) VALUES (?, ?, ?)', [profileId, cleanCounties[i], i === 0 ? 1 : 0]
    );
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

    const hasSectorChanges = data.sectorIds !== undefined;
    const hasCountyChanges = data.countyIds !== undefined;
    if (updates.length === 0 && !hasSectorChanges && !hasCountyChanges) throw new Error('No publisher profile changes were provided.');

    values.push(userId);

    const [profileRows] = await db.query('SELECT publisher_profile_id FROM publisher_profiles WHERE user_id = ? LIMIT 1', [userId]);
    if (!profileRows.length) throw new Error('Publisher profile not found.');
    const profileId = profileRows[0].publisher_profile_id;
    if (updates.length) {
        const [result] = await db.query(`UPDATE publisher_profiles SET ${updates.join(', ')} WHERE user_id = ?`, values);
        if (result.affectedRows === 0) throw new Error('Publisher profile not found.');
    }
    if (hasSectorChanges || hasCountyChanges) {
        const current = await getPublisherProfile(profileId);
        await replacePublisherClassifications(profileId, hasSectorChanges ? data.sectorIds : current.sector_ids, hasCountyChanges ? data.countyIds : current.county_ids);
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
