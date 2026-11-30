
const db = require('../config/db');

async function createOrganisation(data, userId) {
    const {
        organisationName,
        organisationType,
        registrationNumber = null,
        description = null,
        logoUrl = null,
        website = null,
        email = null,
        phone = null,
        country = 'Kenya',
        county = null,
        address = null
    } = data;

    if (!organisationName || !organisationType) {
        throw new Error('Organisation name and type are required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [result] = await connection.query(
            `INSERT INTO organisations
                (
                    organisation_name,
                    organisation_type,
                    registration_number,
                    description,
                    logo_url,
                    website,
                    email,
                    phone,
                    country,
                    county,
                    address,
                    created_by,
                    verification_status,
                    created_at
                )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
            [
                organisationName.trim(),
                organisationType,
                registrationNumber,
                description,
                logoUrl,
                website,
                email,
                phone,
                country,
                county,
                address,
                userId
            ]
        );

        const organisationId = result.insertId;

        await connection.query(
            `INSERT INTO organisation_members
                (
                    organisation_id,
                    user_id,
                    member_role,
                    membership_status,
                    joined_at
                )
             VALUES (?, ?, 'owner', 'active', NOW())`,
            [organisationId, userId]
        );

        await connection.commit();

        return getOrganisationById(organisationId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getOrganisationById(organisationId) {
    const [rows] = await db.query(
        `SELECT *
         FROM organisations
         WHERE organisation_id = ?
         LIMIT 1`,
        [organisationId]
    );

    return rows[0] || null;
}

async function updateOrganisation(organisationId, userId, data) {
    const allowedFields = {
        organisationName: 'organisation_name',
        organisationType: 'organisation_type',
        registrationNumber: 'registration_number',
        description: 'description',
        logoUrl: 'logo_url',
        website: 'website',
        email: 'email',
        phone: 'phone',
        country: 'country',
        county: 'county',
        address: 'address'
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
        throw new Error('No organisation details were provided.');
    }

    const [membership] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND member_role IN ('owner', 'admin')
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, userId]
    );

    if (membership.length === 0) {
        throw new Error('You do not have permission to update this organisation.');
    }

    values.push(organisationId);

    const [result] = await db.query(
        `UPDATE organisations
         SET ${updates.join(', ')}
         WHERE organisation_id = ?`,
        values
    );

    if (result.affectedRows === 0) {
        throw new Error('Organisation not found.');
    }

    return getOrganisationById(organisationId);
}

async function addMember(organisationId, userId, memberUserId, memberRole = 'member') {
    const [permission] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND member_role IN ('owner', 'admin')
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, userId]
    );

    if (permission.length === 0) {
        throw new Error('You do not have permission to add members.');
    }

    const [result] = await db.query(
        `INSERT INTO organisation_members
            (
                organisation_id,
                user_id,
                member_role,
                membership_status,
                joined_at
            )
         VALUES (?, ?, ?, 'active', NOW())`,
        [organisationId, memberUserId, memberRole]
    );

    return {
        organisationMemberId: result.insertId,
        organisationId,
        userId: memberUserId,
        memberRole
    };
}

async function getOrganisationMembers(organisationId, requesterId) {
    const [permission] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, requesterId]
    );

    if (permission.length === 0) {
        throw new Error('You do not have access to this organisation.');
    }

    const [rows] = await db.query(
        `SELECT
            om.organisation_member_id,
            om.user_id,
            om.member_role,
            om.membership_status,
            om.joined_at,
            u.full_name,
            u.email
         FROM organisation_members om
         INNER JOIN users u ON u.user_id = om.user_id
         WHERE om.organisation_id = ?
         ORDER BY om.joined_at ASC`,
        [organisationId]
    );

    return rows;
}

async function updateMemberRole(organisationId, requesterId, memberUserId, memberRole) {
    const [permission] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND member_role = 'owner'
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, requesterId]
    );

    if (permission.length === 0) {
        throw new Error('Only an organisation owner can change member roles.');
    }

    const [result] = await db.query(
        `UPDATE organisation_members
         SET member_role = ?
         WHERE organisation_id = ?
           AND user_id = ?`,
        [memberRole, organisationId, memberUserId]
    );

    if (result.affectedRows === 0) {
        throw new Error('Organisation member not found.');
    }

    return { success: true };
}

async function removeMember(organisationId, requesterId, memberUserId) {
    if (Number(requesterId) === Number(memberUserId)) {
        throw new Error('Use the organisation transfer process before removing yourself as owner.');
    }

    const [permission] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND member_role IN ('owner', 'admin')
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, requesterId]
    );

    if (permission.length === 0) {
        throw new Error('You do not have permission to remove members.');
    }

    const [result] = await db.query(
        `UPDATE organisation_members
         SET membership_status = 'removed'
         WHERE organisation_id = ?
           AND user_id = ?`,
        [organisationId, memberUserId]
    );

    if (result.affectedRows === 0) {
        throw new Error('Organisation member not found.');
    }

    return { success: true };
}

async function listUserOrganisations(userId) {
    const [rows] = await db.query(
        `SELECT
            o.*,
            om.member_role,
            om.membership_status
         FROM organisation_members om
         INNER JOIN organisations o
            ON o.organisation_id = om.organisation_id
         WHERE om.user_id = ?
           AND om.membership_status = 'active'
         ORDER BY o.created_at DESC`,
        [userId]
    );

    return rows;
}

module.exports = {
    createOrganisation,
    getOrganisationById,
    updateOrganisation,
    addMember,
    getOrganisationMembers,
    updateMemberRole,
    removeMember,
    listUserOrganisations
};
