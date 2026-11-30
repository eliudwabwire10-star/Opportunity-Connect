
const db = require('../config/db');

const ORGANISATION_TYPES = [
    'company',
    'ngo',
    'government',
    'school',
    'university',
    'agency',
    'foundation',
    'other'
];

const MEMBER_ROLES = ['owner', 'admin', 'editor', 'member'];

async function createOrganisation(data, userId) {
    const {
        organisationName,
        organisationType = 'other',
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

    if (!userId || !organisationName || !String(organisationName).trim()) {
        throw new Error('User and organisation name are required.');
    }

    if (!ORGANISATION_TYPES.includes(organisationType)) {
        throw new Error('Invalid organisation type.');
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
                String(organisationName).trim(),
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
            if (key === 'organisationName' && !String(data[key]).trim()) {
                throw new Error('Organisation name cannot be empty.');
            }

            if (
                key === 'organisationType' &&
                !ORGANISATION_TYPES.includes(data[key])
            ) {
                throw new Error('Invalid organisation type.');
            }

            updates.push(`${column} = ?`);
            values.push(
                key === 'organisationName'
                    ? String(data[key]).trim()
                    : data[key]
            );
        }
    }

    if (!updates.length) {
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

    if (!membership.length) {
        throw new Error('You do not have permission to update this organisation.');
    }

    values.push(organisationId);

    const [result] = await db.query(
        `UPDATE organisations
         SET ${updates.join(', ')}
         WHERE organisation_id = ?`,
        values
    );

    if (!result.affectedRows) {
        throw new Error('Organisation not found.');
    }

    return getOrganisationById(organisationId);
}

async function addMember(
    organisationId,
    userId,
    memberUserId,
    memberRole = 'member'
) {
    if (!organisationId || !userId || !memberUserId) {
        throw new Error('Organisation, requesting user and new member are required.');
    }

    if (!MEMBER_ROLES.includes(memberRole) || memberRole === 'owner') {
        throw new Error('Invalid member role. Ownership must be transferred separately.');
    }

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

    if (!permission.length) {
        throw new Error('You do not have permission to add members.');
    }

    const [existing] = await db.query(
        `SELECT organisation_member_id, membership_status
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
         LIMIT 1`,
        [organisationId, memberUserId]
    );

    if (existing.length) {
        if (existing[0].membership_status === 'active') {
            throw new Error('This user is already an active member.');
        }

        const [updated] = await db.query(
            `UPDATE organisation_members
             SET member_role = ?,
                 membership_status = 'active',
                 joined_at = NOW()
             WHERE organisation_id = ?
               AND user_id = ?`,
            [memberRole, organisationId, memberUserId]
        );

        return {
            organisationMemberId: existing[0].organisation_member_id,
            organisationId,
            userId: memberUserId,
            memberRole,
            membershipStatus: 'active'
        };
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
        memberRole,
        membershipStatus: 'active'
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

    if (!permission.length) {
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

async function updateMemberRole(
    organisationId,
    requesterId,
    memberUserId,
    memberRole
) {
    if (!MEMBER_ROLES.includes(memberRole) || memberRole === 'owner') {
        throw new Error('Invalid member role. Ownership must be transferred separately.');
    }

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

    if (!permission.length) {
        throw new Error('Only an organisation owner can change member roles.');
    }

    const [result] = await db.query(
        `UPDATE organisation_members
         SET member_role = ?
         WHERE organisation_id = ?
           AND user_id = ?
           AND membership_status = 'active'
           AND member_role <> 'owner'`,
        [memberRole, organisationId, memberUserId]
    );

    if (!result.affectedRows) {
        throw new Error('Active non-owner organisation member not found.');
    }

    return { success: true };
}

async function removeMember(organisationId, requesterId, memberUserId) {
    if (Number(requesterId) === Number(memberUserId)) {
        throw new Error('The organisation owner cannot remove themselves.');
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

    if (!permission.length) {
        throw new Error('You do not have permission to remove members.');
    }

    const [target] = await db.query(
        `SELECT member_role
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, memberUserId]
    );

    if (!target.length) {
        throw new Error('Active organisation member not found.');
    }

    if (target[0].member_role === 'owner') {
        throw new Error('The organisation owner cannot be removed. Transfer ownership first.');
    }

    if (
        target[0].member_role === 'admin' &&
        Number(requesterId) !== Number(memberUserId)
    ) {
        const [requester] = await db.query(
            `SELECT member_role
             FROM organisation_members
             WHERE organisation_id = ?
               AND user_id = ?
               AND membership_status = 'active'
             LIMIT 1`,
            [organisationId, requesterId]
        );

        if (!requester.length || requester[0].member_role !== 'owner') {
            throw new Error('Only the owner can remove another administrator.');
        }
    }

    const [result] = await db.query(
        `UPDATE organisation_members
         SET membership_status = 'suspended'
         WHERE organisation_id = ?
           AND user_id = ?`,
        [organisationId, memberUserId]
    );

    return {
        success: result.affectedRows > 0
    };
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
