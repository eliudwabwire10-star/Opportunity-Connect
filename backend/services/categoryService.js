
const db = require('../config/db');

async function getCategories({ includeInactive = false } = {}) {
    const conditions = includeInactive ? '' : 'WHERE is_active = 1';

    const [rows] = await db.query(
        `SELECT
            category_id,
            category_name,
            parent_category_id,
            description,
            is_active
         FROM categories
         ${conditions}
         ORDER BY category_name ASC`
    );

    return rows;
}

async function getCategoryById(categoryId) {
    const [rows] = await db.query(
        `SELECT *
         FROM categories
         WHERE category_id = ?
         LIMIT 1`,
        [categoryId]
    );

    return rows[0] || null;
}

async function createCategory({
    categoryName,
    parentCategoryId = null,
    description = null
}) {
    if (!categoryName || !String(categoryName).trim()) {
        throw new Error('Category name is required.');
    }

    const [result] = await db.query(
        `INSERT INTO categories
            (
                category_name,
                parent_category_id,
                description,
                is_active
            )
         VALUES (?, ?, ?, 1)`,
        [
            String(categoryName).trim(),
            parentCategoryId,
            description
        ]
    );

    return getCategoryById(result.insertId);
}

async function updateCategory(categoryId, data) {
    const allowedFields = {
        categoryName: 'category_name',
        parentCategoryId: 'parent_category_id',
        description: 'description',
        isActive: 'is_active'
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
        throw new Error('No category changes were provided.');
    }

    values.push(categoryId);

    const [result] = await db.query(
        `UPDATE categories
         SET ${updates.join(', ')}
         WHERE category_id = ?`,
        values
    );

    if (result.affectedRows === 0) {
        throw new Error('Category not found.');
    }

    return getCategoryById(categoryId);
}

async function getSectors({ includeInactive = false } = {}) {
    const conditions = includeInactive ? '' : 'WHERE is_active = 1';

    const [rows] = await db.query(
        `SELECT sector_id, sector_name, description, is_active
         FROM sectors
         ${conditions}
         ORDER BY sector_name ASC`
    );

    return rows;
}

async function getCounties() {
    const [rows] = await db.query(
        `SELECT county_id, county_code, county_name
         FROM counties
         WHERE is_active = 1
         ORDER BY county_name ASC`
    );
    return rows;
}

async function getSectorById(sectorId) {
    const [rows] = await db.query(
        `SELECT *
         FROM sectors
         WHERE sector_id = ?
         LIMIT 1`,
        [sectorId]
    );

    return rows[0] || null;
}

async function createSector({ sectorName, description = null }) {
    if (!sectorName || !String(sectorName).trim()) {
        throw new Error('Sector name is required.');
    }

    const [result] = await db.query(
        `INSERT INTO sectors
            (sector_name, description, is_active)
         VALUES (?, ?, 1)`,
        [String(sectorName).trim(), description]
    );

    return getSectorById(result.insertId);
}

async function updateSector(sectorId, data) {
    const allowedFields = {
        sectorName: 'sector_name',
        description: 'description',
        isActive: 'is_active'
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
        throw new Error('No sector changes were provided.');
    }

    values.push(sectorId);

    const [result] = await db.query(
        `UPDATE sectors
         SET ${updates.join(', ')}
         WHERE sector_id = ?`,
        values
    );

    if (result.affectedRows === 0) {
        throw new Error('Sector not found.');
    }

    return getSectorById(sectorId);
}

module.exports = {
    getCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    getSectors,
    getCounties,
    getSectorById,
    createSector,
    updateSector
};
