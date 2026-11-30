
const db = require('../config/db');

async function createRole({ roleName, description = null }) {
    if (!roleName?.trim()) {
        throw new Error('Role name is required.');
    }

    const [result] = await db.query(
        `INSERT INTO roles (role_name, description)
         VALUES (?, ?)`,
        [roleName.trim(), description?.trim() || null]
    );

    return result.insertId;
}

async function getAllRoles() {
    const [rows] = await db.query(
        `SELECT role_id, role_name, description
         FROM roles
         ORDER BY role_name ASC`
    );

    return rows;
}

async function getRoleById(roleId) {
    const [rows] = await db.query(
        `SELECT role_id, role_name, description
         FROM roles
         WHERE role_id = ?`,
        [roleId]
    );

    return rows[0] || null;
}

async function updateRole({ roleId, roleName, description }) {
    if (!roleId || !roleName?.trim()) {
        throw new Error('Role ID and role name are required.');
    }

    const [result] = await db.query(
        `UPDATE roles
         SET role_name = ?, description = ?
         WHERE role_id = ?`,
        [roleName.trim(), description?.trim() || null, roleId]
    );

    if (!result.affectedRows) {
        throw new Error('Role not found.');
    }

    return true;
}

async function deleteRole(roleId) {
    const [result] = await db.query(
        `DELETE FROM roles WHERE role_id = ?`,
        [roleId]
    );

    if (!result.affectedRows) {
        throw new Error('Role not found.');
    }

    return true;
}

async function assignRole({ userId, roleId }) {
    if (!userId || !roleId) {
        throw new Error('User ID and role ID are required.');
    }

    const [user] = await db.query(
        'SELECT user_id FROM users WHERE user_id = ?',
        [userId]
    );

    if (!user.length) {
        throw new Error('User not found.');
    }

    const [role] = await db.query(
        'SELECT role_id FROM roles WHERE role_id = ?',
        [roleId]
    );

    if (!role.length) {
        throw new Error('Role not found.');
    }

    await db.query(
        `INSERT IGNORE INTO user_roles (user_id, role_id)
         VALUES (?, ?)`,
        [userId, roleId]
    );

    return true;
}

async function removeRole({ userId, roleId }) {
    const [result] = await db.query(
        `DELETE FROM user_roles
         WHERE user_id = ? AND role_id = ?`,
        [userId, roleId]
    );

    return result.affectedRows > 0;
}

async function getUserRoles(userId) {
    const [rows] = await db.query(
        `SELECT
            r.role_id,
            r.role_name,
            r.description,
            ur.assigned_at
         FROM user_roles ur
         JOIN roles r ON r.role_id = ur.role_id
         WHERE ur.user_id = ?
         ORDER BY r.role_name ASC`,
        [userId]
    );

    return rows;
}

module.exports = {
    createRole,
    getAllRoles,
    getRoleById,
    updateRole,
    deleteRole,
    assignRole,
    removeRole,
    getUserRoles
};
