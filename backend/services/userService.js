const db = require('../config/db');

async function getUserById(userId) {
    const [rows] = await db.query(
        `SELECT
            u.user_id, u.full_name, u.email, u.phone, u.account_status,
            u.email_verified_at, u.phone_verified_at, u.last_login_at,
            u.created_at, p.bio, p.profile_photo, p.country, p.county,
            p.town, p.website, p.linkedin_url, p.education_level,
            p.professional_field
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.user_id
         WHERE u.user_id = ?
         LIMIT 1`,
        [userId]
    );
    return rows[0] || null;
}

async function getUserByEmail(email) {
    const [rows] = await db.query(
        `SELECT user_id, full_name, email, phone, account_status,
                email_verified_at, created_at
         FROM users WHERE email = ? LIMIT 1`,
        [String(email).trim().toLowerCase()]
    );
    return rows[0] || null;
}

async function updateUser(userId, data) {
    const allowedFields = { fullName: 'full_name', phone: 'phone' };
    const updates = [];
    const values = [];
    for (const [key, column] of Object.entries(allowedFields)) {
        if (data[key] !== undefined) {
            updates.push(`${column} = ?`);
            values.push(String(data[key]).trim());
        }
    }
    if (!updates.length) throw new Error('No valid user details were provided.');
    updates.push('updated_at = NOW()');
    values.push(userId);
    const [result] = await db.query(
        `UPDATE users SET ${updates.join(', ')} WHERE user_id = ?`, values
    );
    if (!result.affectedRows) throw new Error('User not found.');
    return getUserById(userId);
}

async function getUserProfile(userId) {
    const [rows] = await db.query(
        'SELECT * FROM user_profiles WHERE user_id = ? LIMIT 1', [userId]
    );
    return rows[0] || null;
}

async function createOrUpdateProfile(userId, data) {
    const allowedFields = {
        bio: 'bio', country: 'country', county: 'county', town: 'town',
        website: 'website', linkedinUrl: 'linkedin_url',
        educationLevel: 'education_level', professionalField: 'professional_field'
    };
    const fields = [];
    const values = [];
    for (const [key, column] of Object.entries(allowedFields)) {
        if (data[key] !== undefined) {
            fields.push(column);
            values.push(data[key]);
        }
    }
    if (!fields.length) throw new Error('No profile information was provided.');
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [existing] = await connection.query(
            'SELECT profile_id FROM user_profiles WHERE user_id = ? LIMIT 1 FOR UPDATE',
            [userId]
        );
        if (existing.length) {
            await connection.query(
                `UPDATE user_profiles SET ${fields.map(field => `${field} = ?`).join(', ')} WHERE user_id = ?`,
                [...values, userId]
            );
        } else {
            await connection.query(
                `INSERT INTO user_profiles (user_id, ${fields.join(', ')}, created_at)
                 VALUES (?, ${fields.map(() => '?').join(', ')}, NOW())`,
                [userId, ...values]
            );
        }
        await connection.commit();
        return getUserProfile(userId);
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function updateProfilePhoto(userId, photoUrl) {
    await db.query(
        `INSERT INTO user_profiles (user_id, profile_photo, created_at)
         VALUES (?, ?, NOW())
         ON DUPLICATE KEY UPDATE profile_photo = VALUES(profile_photo)`,
        [userId, photoUrl]
    );
    return getUserProfile(userId);
}

async function getUserRoles(userId) {
    const [rows] = await db.query(
        `SELECT r.role_id, r.role_name, r.description
         FROM user_roles ur INNER JOIN roles r ON r.role_id = ur.role_id
         WHERE ur.user_id = ?`, [userId]
    );
    return rows;
}

async function deleteUserPermanently(userId) {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [users] = await connection.query('SELECT user_id FROM users WHERE user_id = ? LIMIT 1 FOR UPDATE', [userId]);
        if (!users.length) { const e = new Error('User not found.'); e.statusCode = 404; throw e; }
        const [admins] = await connection.query(`SELECT ur.role_id FROM user_roles ur
            INNER JOIN roles r ON r.role_id = ur.role_id
            WHERE ur.user_id = ? AND LOWER(REPLACE(r.role_name, '_', ' ')) = 'super admin' LIMIT 1`, [userId]);
        if (admins.length) { const e = new Error('A Super Admin account cannot be deleted from user management.'); e.statusCode = 403; throw e; }
        await connection.query('DELETE FROM users WHERE user_id = ?', [userId]);
        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
            const e = new Error('This account is linked to protected records (such as published opportunities, applications, or payment records). Those records must be handled before this account can be permanently deleted. No data was deleted.');
            e.statusCode = 409;
            throw e;
        }
        throw error;
    } finally { connection.release(); }
}

async function updateAccountStatus(userId, status) {
    const allowedStatuses = ['active', 'pending', 'suspended', 'disabled'];
    if (!allowedStatuses.includes(status)) throw new Error('Invalid account status.');
    const [result] = await db.query(
        'UPDATE users SET account_status = ?, updated_at = NOW() WHERE user_id = ?',
        [status, userId]
    );
    if (!result.affectedRows) throw new Error('User not found.');
    return getUserById(userId);
}

async function listUsers({ search = '', status = null, limit = 20, offset = 0 } = {}) {
    const conditions = [];
    const values = [];
    if (search) {
        conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
        const term = `%${search}%`;
        values.push(term, term, term);
    }
    if (status) { conditions.push('u.account_status = ?'); values.push(status); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);
    const [rows] = await db.query(
        `SELECT u.user_id, u.full_name, u.email, u.phone, u.account_status,
                u.email_verified_at, u.created_at
         FROM users u ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
        [...values, safeLimit, safeOffset]
    );
    return rows;
}

module.exports = {
    getUserById, getUserByEmail, updateUser, getUserProfile,
    createOrUpdateProfile, updateProfilePhoto, getUserRoles,
    updateAccountStatus, deleteUserPermanently, listUsers
};